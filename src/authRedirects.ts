import {
  changePasswordPath,
  loginPath,
  resetPasswordChangeHandler,
  resetUnauthorizedHandler,
  setPasswordChangeHandler,
  setUnauthorizedHandler,
} from "@/api/client";
import { router } from "@/router";

// Doc 10 §13: on any 401 go to /login?next=<path>, and on 403
// password_change_required (doc 10 §4.3) to /change-password?next=<path>.
// Router navigation keeps the app loaded instead of reloading the page.

function currentPath(): string {
  const { pathname, search } = router.state.location;
  return pathname + search;
}

/** installAuthRedirects replaces the API client's default hooks; call it before the first render. */
export function installAuthRedirects(): () => void {
  setUnauthorizedHandler(() => {
    if (router.state.location.pathname !== "/login") {
      void router.navigate(loginPath(currentPath()), { replace: true });
    }
  });
  setPasswordChangeHandler(() => {
    const { pathname } = router.state.location;
    if (pathname !== "/change-password" && pathname !== "/login") {
      void router.navigate(changePasswordPath(currentPath()), { replace: true });
    }
  });
  return () => {
    resetUnauthorizedHandler();
    resetPasswordChangeHandler();
  };
}
