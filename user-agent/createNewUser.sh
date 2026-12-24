#!/bin/bash

set -e

# utility function
echoerr() { echo "$@" 1>&2; }

user=$1
class=$2

skeldir="/srv/sauce/user-agent/skel"
homedir="/home/$class/$user/"
webdir="/srv/users/$class/$user/"
dyndir="/srv/users-dyn/$class/$user/"
spool="/home/var/spool/mail/$user"

# The account was only just added to LDAP, and this host can take a while to see it. Wait before
# looking at any files, because until then their owner shows up as unknown.
timeout=300
elapsed=0
until id "$user" &>/dev/null; do
  if [ $elapsed -ge $timeout ]; then
    echoerr "ERROR: user $user was not found after $timeout seconds"
    exit 1
  fi
  sleep 2
  elapsed=$((elapsed + 2))
done

# This script can run again after a failed attempt. Giving the home directory to the user is the last
# step, so if that is done there is nothing left to do. Never write to it as root after that point.
if [ "$(stat -c %U "$homedir" 2>/dev/null)" = "$user" ]; then
  echo "$homedir is already set up"
  exit 0
fi

ensurenew() {
  if [ -d $1 ]; then
    echoerr "WARNING: $1 already exists"
    #exit 1
  fi
}

ensurenew $homedir
ensurenew $webdir
ensurenew $dyndir
ensurenew $spool

echo "Creating user directories"

mkdir -p $homedir
mkdir -p $webdir
mkdir -p $dyndir
touch $spool

echo "Creating mail symlinks"

ln -sfn $spool "$homedir/.mail"
ln -sfn "$homedir/.mail" "$homedir/.mailbox"
ln -sfn $webdir "$homedir/web-docs"
ln -sfn $dyndir "$homedir/web-dynamic"

echo "Copying in skel"

cp -r $skeldir/* $homedir

echo "Setting permissions"
chown "$user:users" $webdir
chown "$user:users" $dyndir

chmod 660 $spool
chown "$user:mail" $spool

echo "Updating Postfix"
/usr/sbin/postfix reload

echo "Handing over the home directory"
chmod -R 0700 $homedir
chown -R "$user:users" $homedir
