#!/usr/bin/env python
import pika
from dotenv import load_dotenv
import os
import discord
from discord.ext import commands, tasks
import asyncio 
import threading
import json
import time
import requests
import aiohttp
import logging

load_dotenv()




logger = logging.getLogger(__name__)


intents = discord.Intents.default()
intents.message_content = True
intents.members = True

client=commands.Bot(command_prefix="!", intents=intents)

# A thread-safe queue to pass messages from RabbitMQ to Discord event loop
message_queue = asyncio.Queue()

def handle_thread_exception(args):
    print(f"Unhandled exception in thread {args.thread.name}: {args.exc_value}")
    os._exit(1)  # Immediately exits the process with a non-zero code

#Send ping to sauce to approve or deny account
async def post_data(task_id, status, interaction, view):
    async with aiohttp.ClientSession() as session:
        try:
            async with session.post(
                f"{os.getenv('SAUCE_URL', 'http://sauce:7567').rstrip('/')}/admin/discord",
                json={'id': task_id, 'reject': status},
                headers={'Authorization': f"Bearer {os.getenv('DISCORD_AGENT_TOKEN', '')}"},
            ) as resp:
                if resp.status // 100 == 2:  # Any 2xx success code
                    for child in view.children:
                        child.disabled = True
                    
                    if status == "true":
                        await interaction.edit_original_response(
                            content="❌ Account Rejected.",
                            view=view
                        )
                    else:
                        await interaction.edit_original_response(
                            content="✅ Account Accepted!",
                            view=view
                        )
                else:
                    await interaction.edit_original_response(content="❌ Something went wrong.", view=view)
        except Exception as e:
            logger.exception("Failed to send POST request")
            await interaction.edit_original_response(content="❌ Failed to contact server.", view=view)


#Buttons for discord message
class Buttons(discord.ui.View):
    # each message gets its own view holding the ID of the task it was created for, so clicking a
    # button on an older message acts on that message's task rather than the most recent one
    def __init__(self, task_id, *, timeout=None):
        super().__init__(timeout=timeout)
        self.task_id = task_id

    @discord.ui.button(label="Accept", style=discord.ButtonStyle.green)
    async def accept_button(self, interaction: discord.Interaction, button: discord.ui.Button):
        await interaction.response.defer()
        await post_data(self.task_id, "false", interaction, self)

    @discord.ui.button(label="Reject", style=discord.ButtonStyle.red)
    async def reject_button(self, interaction: discord.Interaction, button: discord.ui.Button):
        await interaction.response.defer()
        await post_data(self.task_id, "true", interaction, self)


# ---- RabbitMQ Consumer Thread ----
def rabbitmq_consumer(loop):
    def callback(ch, method, properties, body):
        message = body.decode()
        print(f"[RabbitMQ] Received: {message}")
        asyncio.run_coroutine_threadsafe(message_queue.put(message), loop)

    credentials = pika.PlainCredentials(os.getenv("RABBITMQ_DEFAULT_USER"), os.getenv("RABBITMQ_DEFAULT_PASS"))

    try:
        connection = pika.BlockingConnection(pika.ConnectionParameters(
            host=os.getenv("RABBITMQ_HOST"),
            credentials=credentials
        ))
        channel = connection.channel()
        channel.queue_declare(queue='discord', durable=True)
        channel.basic_consume(queue='discord', on_message_callback=callback, auto_ack=True)
        print('[RabbitMQ] Listening for messages...')
        channel.start_consuming()
    except Exception as e:
        logger.exception("RabbitMQ connection failed")
        raise

# Discord rejects the whole message if an embed field is longer than this
MAX_FIELD_LENGTH = 1024

async def post_request(channel, message):
    embed = discord.Embed(title="Account Request", color=0x31425E)
    for label, key in [
        ("id", "id"),
        ("Username:", "username"),
        ("Email:", "email"),
        ("Name:", "name"),
        ("ClassYear:", "classYear"),
    ]:
        embed.add_field(name=label, value=str(message.get(key))[:MAX_FIELD_LENGTH], inline=False)

    view = Buttons(message.get("id"))
    view.add_item(discord.ui.Button(label="Review Online", style=discord.ButtonStyle.link, url=message.get("url")))

    await channel.send(view=view, embed=embed)

## Discord bot main loop, checks for new items in the queue, and handles them accordingly
@tasks.loop(seconds=0.5)
async def discord_rabbit_listener():
    global message_queue
    channel_id = os.getenv("CHANNEL_ID")
    channel = client.get_channel(int(channel_id))
    if channel is None:
        print("[Error] Discord channel not found.")
        return
    
    while not message_queue.empty():
        raw_msg = await message_queue.get()
        try:
            await post_request(channel, json.loads(raw_msg))
        except Exception:
            # an uncaught error would stop this loop for good; staff still get the request by email
            logger.exception("Could not post an account request to Discord")


# ---- Discord Bot Events ----
@client.event
async def on_ready():
    print(f'[Discord] Logged in as {client.user}')

    loop = asyncio.get_running_loop()
    threading.excepthook = handle_thread_exception
    threading.Thread(target=rabbitmq_consumer, args=(loop,), daemon=True).start()
    discord_rabbit_listener.start()

# ---- START ----
if __name__ == '__main__':

    
    load_dotenv()

    token = os.getenv("DISCORD_TOKEN")
    user = os.getenv("RABBITMQ_DEFAULT_USER")
    passwd = os.getenv("RABBITMQ_DEFAULT_PASS")
    host = os.getenv("RABBITMQ_HOST")
    channel_id = os.getenv("CHANNEL_ID")

    client.run(token)
