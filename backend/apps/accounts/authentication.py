from allauth.headless.contrib.rest_framework.authentication import XSessionTokenAuthentication


class SessionTokenAuthentication(XSessionTokenAuthentication):
    """
    Mobile app login: reads the "X-Session-Token" header that allauth returns
    at login.

    allauth's version makes protected endpoints answer "403 Forbidden" when no
    valid token is sent. We answer "401 Unauthorized" instead, which tells the
    apps "you need to log in (again)", e.g. when a token has expired.
    """

    def authenticate_header(self, request) -> str:
        return "X-Session-Token"
