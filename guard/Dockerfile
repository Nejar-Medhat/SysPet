FROM ubuntu:22.04

ENV TZ=Africa/Cairo
ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y \
    bash \
    coreutils \
    util-linux \
    socat \
    jq \
    iproute2 \
    procps \
    gawk \
    tzdata \
    && ln -snf /usr/share/zoneinfo/$TZ /etc/localtime \
    && echo $TZ > /etc/timezone \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

CMD ["/bin/bash", "/app/guard/guard_service.sh"]
