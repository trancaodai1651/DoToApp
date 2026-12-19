FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY apps apps
COPY dashboard dashboard
COPY modules modules
COPY packages packages
COPY database database
COPY connectors connectors
RUN mkdir /data && chown node:node /data
ARG FARM_REVISION=unknown
LABEL org.opencontainers.image.revision=$FARM_REVISION
ENV FARM_REVISION=$FARM_REVISION
USER node
CMD ["node","apps/central.js"]
