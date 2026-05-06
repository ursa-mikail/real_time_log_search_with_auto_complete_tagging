FROM golang:1.22-alpine AS builder

WORKDIR /app

# Install build deps
RUN apk add --no-cache git

# Copy everything so go mod tidy can resolve all imports from source
COPY . .

# Tidy writes go.sum from actual imports, then download fetches modules
RUN go mod tidy && go mod download

# Build static binary
RUN CGO_ENABLED=0 GOOS=linux go build -o /logforge-server ./cmd/server

FROM alpine:3.19
RUN apk add --no-cache ca-certificates tzdata
WORKDIR /app
COPY --from=builder /logforge-server .

EXPOSE 8080
CMD ["./logforge-server"]
