import { useRouter } from "expo-router";

type Router = ReturnType<typeof useRouter>;

// Navigation rules shared by several screens.

// Back to the home page that is already open, instead of opening a second one
// on top (which made swiping back from home show home again).
export function goHome(router: Router) {
  router.dismissTo("/");
}

// After sign-in or sign-up: remove the sign-in screens so swiping back can't
// return to them, then continue where the customer was going.
//   screens: how many sign-in screens are open (login + otp = 2,
//            login + email-recovery + email-otp = 3)
//   next:    "checkout" when the customer tapped Checkout before signing in
export function finishSignIn(router: Router, screens: number, next?: string) {
  if (router.canDismiss()) router.dismiss(screens);
  else router.replace("/");
  if (next === "checkout") router.push("/checkout");
}

// Set when the customer taps "Proceed" after editing the cart from checkout,
// so checkout reopens the price comparison when it comes back into view.
let returnToCompare = false;
export function markReturnToCompare() {
  returnToCompare = true;
}
export function takeReturnToCompare() {
  const value = returnToCompare;
  returnToCompare = false;
  return value;
}