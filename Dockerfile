FROM node:24-alpine
WORKDIR /app
COPY --chown=node:node package.json package-lock.json server.mjs agmarknet.mjs india-places.mjs ./
COPY --chown=node:node public ./public
COPY --chown=node:node data ./data
COPY --chown=node:node licenses ./licenses
ENV HOST=0.0.0.0 PORT=4173
USER node
EXPOSE 4173
CMD ["node", "server.mjs"]
