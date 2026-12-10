FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends iproute2 procps coreutils && rm -rf /var/lib/apt/lists/*
WORKDIR /app
CMD ["python3", "/app/guard/guard_service.py"]
