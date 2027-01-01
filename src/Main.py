"""Batch collection for the desktop worker."""
from typing import List, Tuple

from src import crawler, extractor, writer
from src.utils import logger


def _parse_urls(text: str) -> List[str]:
    parsed: List[str] = []
    for line in text.splitlines():
        line = line.strip()
        if line:
            parsed.append(line)
    return parsed


def _process_single_url(url: str) -> Tuple[str, str, str]:
    fetch_result = crawler.fetch_url(url)

    if fetch_result.error:
        if "404" in fetch_result.error:
            logger.info("状态：网页404")
        elif "超时" in fetch_result.error or "Timeout" in fetch_result.error:
            logger.info("状态：网页连接超时")
        else:
            logger.info("状态：链接无效")
        return ("", "网页无邮箱", "链接无效")

    if not fetch_result.success or not fetch_result.html:
        logger.info("状态：链接无效")
        return ("", "网页无邮箱", "链接无效")

    logger.info("2. 提取教师简介中……")
    profile_text = extractor.extract_teacher_profile(fetch_result.html, url)

    if profile_text:
        logger.info("提取成功")
    else:
        logger.info("提取失败")
        logger.info("页面不存在教师简介信息")

    logger.info("3. 提取教师邮箱中……")
    logger.info("尝试从页面提取……")

    email = extractor.extract_email(fetch_result.html, url)
    if not email:
        email = "网页无邮箱"

    extractor.clear_pdf_cache()

    if not profile_text:
        logger.info("状态：主页无内容")
        return ("", email, "主页无内容")

    if extractor.is_corner_content(profile_text):
        logger.info("检测到内容几乎全为导航/公告等非教师简介，不填入表格")
        return ("", email, "主页无内容")

    max_len = 1500
    if len(profile_text) > max_len:
        profile_text = profile_text[:max_len]

    logger.info("提取完成")
    return (profile_text, email, "")


def run_crawl(
    urls_text: str,
    timeout: int,
    retries: int,
    delay_min: float,
    delay_max: float,
    min_content_len: int,
) -> List[writer.ResultRow]:
    crawler.REQUEST_TIMEOUT = timeout
    crawler.MAX_RETRIES = retries
    crawler.RANDOM_DELAY_MIN = delay_min
    crawler.RANDOM_DELAY_MAX = delay_max
    extractor.MIN_CONTENT_LENGTH = min_content_len

    url_list = _parse_urls(urls_text)

    if not url_list:
        logger.info("未发现有效 URL，请检查输入。")
        return []

    total = len(url_list)
    logger.info("［开始采集］")
    logger.info(f"共 {total} 个URL")
    logger.info("")

    results: List[writer.ResultRow] = []

    for idx, url in enumerate(url_list, 1):
        logger.info(f"［{idx}/{total}］")
        logger.info(f"URL：{url}")
        logger.info("")

        content, email, has_content = _process_single_url(url)
        results.append((content, email, has_content))
        logger.info("")

        if idx < total:
            crawler.random_delay()

    total = len(results)
    has_content = sum(1 for _, _, c in results if c == "")
    no_content = sum(1 for _, _, c in results if c == "主页无内容")
    dead_link = sum(1 for _, _, c in results if c == "链接无效")

    logger.info("")
    logger.info("［采集完成］")
    logger.info(f"总计: {total}  |  有内容: {has_content}  |  无内容: {no_content}  |  无效: {dead_link}")
    return results
