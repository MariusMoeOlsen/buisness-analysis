// Maps the URLs to the two languages. The pages live in app/[lang]/:
//   "/", "/analyse", "/innboks"  -> Norwegian (rewritten to /no/..., the URL stays the same)
//   "/en", "/en/analyse", ...    -> English
//   "/no/..."                    -> redirected to the short Norwegian URL

import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const url = request.nextUrl.clone();

  if (pathname === "/en" || pathname.startsWith("/en/")) return NextResponse.next();

  if (pathname === "/no" || pathname.startsWith("/no/")) {
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url);
  }

  url.pathname = `/no${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Pages only: not the API, Next.js's own files or the favicon.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
