# Node.js 26 (Active LTS), Debian trixie slim
FROM node:26-trixie-slim

# bubblewrap + socat: required by Claude Code's Bash sandbox on Linux
# git: used by VS Code and Claude Code
RUN apt-get update \
 && apt-get install -y --no-install-recommends bubblewrap socat git ca-certificates \
 && rm -rf /var/lib/apt/lists/*

USER node
