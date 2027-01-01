"""One desktop operation per process. stdin and stdout carry UTF-8 JSON lines."""
import json
import sys


def send(**event):
    print(json.dumps(event, ensure_ascii=False), flush=True)


def main():
    request = json.load(sys.stdin)
    if "rows" in request:
        from src import writer
        writer.logger.info = lambda message: None
        writer.write_excel(request["rows"], request["path"])
        send(saved=True)
        return

    from src import Main

    # The web app normally sends each message to both stdout and its SSE queue.
    # Here the pipe replaces both destinations.
    class DesktopEvents:
        def put(self, message):
            if message != "__DONE__":
                send(log=message)

    Main._original_logger_info = lambda message: None
    Main._sse_queue = DesktopEvents()
    Main._run_crawl(**request)
    send(rows=Main._results)


if __name__ == "__main__":
    main()
