// Only return to known in-app screens, never an arbitrary redirect target.
export function returnPath(value: string | null) {
  if (value && (/^\/(owner|neighbour|history|connections|profile|pets|dogs|api\/health)$/.test(value)
    || /^\/invite\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)
    || value === "/owner?screen=neighbours")) return value;
  return "/owner";
}

export function callbackUrl(origin: string, next: string, recovery = false) {
  const url = new URL("/auth/callback", origin);
  url.searchParams.set("next", returnPath(next));
  if (recovery) url.searchParams.set("recovery", "1");
  return url.href;
}

export function authMessage(error: { code?: string; status?: number }) {
  if (error.status === 429 || error.code === "over_email_send_rate_limit") {
    return "Too many attempts. Please wait a few minutes before trying again.";
  }
  switch (error.code) {
    case "email_not_confirmed": return "Confirm your email first. Check your inbox and spam folder.";
    case "invalid_credentials": return "Email or password incorrect. Try again, reset your password or continue with Google.";
    case "weak_password": return "Choose a stronger password with a mix of letters, numbers and symbols.";
    case "same_password": return "Choose a password different from your current one.";
    case "email_address_not_authorized": return "We can’t send email to this address yet. Please continue with Google.";
    case "email_address_invalid": return "Enter a valid email address.";
    case "user_already_exists": return "Try signing in or resetting your password.";
    case "signup_disabled": return "Email registration is currently unavailable. Try Google instead.";
    default: return "We couldn’t complete that step. Please try again or continue with Google.";
  }
}
