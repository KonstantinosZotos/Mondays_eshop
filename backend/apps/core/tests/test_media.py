"""Uploads served in development, in pieces when asked (so videos play in Safari)."""

import pytest
from django.http import Http404
from django.test import RequestFactory

from apps.core.media import serve_media


@pytest.fixture
def media(tmp_path):
    (tmp_path / "clip.mp4").write_bytes(bytes(range(256)) * 4)  # 1024 bytes
    return str(tmp_path)


def get(media: str, path: str = "clip.mp4", range_header: str | None = None):
    headers = {"HTTP_RANGE": range_header} if range_header else {}
    return serve_media(RequestFactory().get(f"/media/{path}", **headers), path, media)


def body(response) -> bytes:
    return b"".join(response.streaming_content)


def test_the_whole_file_says_it_can_be_sent_in_pieces(media):
    response = get(media)
    assert response.status_code == 200
    assert (response["Content-Type"], response["Accept-Ranges"]) == ("video/mp4", "bytes")
    assert len(body(response)) == 1024


@pytest.mark.parametrize(
    ("asked", "content_range", "length"),
    [
        ("bytes=0-99", "bytes 0-99/1024", 100),
        ("bytes=1000-", "bytes 1000-1023/1024", 24),  # to the end
        ("bytes=-10", "bytes 1014-1023/1024", 10),  # the last 10 bytes
        ("bytes=1000-5000", "bytes 1000-1023/1024", 24),  # past the end: up to the end
    ],
)
def test_a_piece_of_the_file(media, asked, content_range, length):
    response = get(media, range_header=asked)
    assert response.status_code == 206
    assert response["Content-Range"] == content_range
    data = body(response)
    assert len(data) == length == int(response["Content-Length"])


def test_a_piece_outside_the_file_is_refused(media):
    response = get(media, range_header="bytes=5000-")
    assert (response.status_code, response["Content-Range"]) == (416, "bytes */1024")


def test_missing_files_and_paths_outside_the_folder_are_not_found(media):
    with pytest.raises(Http404):
        get(media, "nothing.mp4")
    with pytest.raises(Http404):
        get(media, "../secret.txt")
