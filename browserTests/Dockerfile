# syntax=docker/dockerfile:1

FROM node:22-bookworm
WORKDIR /home/node/app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json .mocharc.json ./
COPY src src/

CMD ["npm", "run", "test"]
