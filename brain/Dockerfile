FROM ubuntu:22.04

ENV TZ=Africa/Cairo
ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y \
    bash \
    gawk \
    coreutils \
    tzdata \
    && ln -snf /usr/share/zoneinfo/$TZ /etc/localtime \
    && echo $TZ > /etc/timezone \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY brain.sh /app/brain.sh

RUN chmod +x /app/brain.sh

CMD ["/bin/bash", "/app/brain.sh"]
