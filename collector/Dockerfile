FROM ubuntu:22.04

ENV TZ=Africa/Cairo
ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y \
    bash \
    procps \
    coreutils \
    gawk \
    util-linux \
    tzdata \
    libnotify-bin \
    && ln -snf /usr/share/zoneinfo/$TZ /etc/localtime \
    && echo $TZ > /etc/timezone \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY collector.sh /app/collector.sh

RUN chmod +x /app/collector.sh

CMD ["/bin/bash", "/app/collector.sh"]
