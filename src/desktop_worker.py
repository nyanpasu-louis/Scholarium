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

    from src.Main import run_crawl
    from src.utils import logger

    logger.info = lambda message: send(log=message)
    # The desktop save dialog handles the export name.
    request.pop("output_filename", None)
    send(rows=run_crawl(**request))


if __name__ == "__main__":
    main()
