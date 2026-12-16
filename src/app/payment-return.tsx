import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { colors } from "../constants/vendu";

// Web only: when this page opens in the Paystack pop-up window, hand the result
// back to the payment screen and close the pop-up. Does nothing on phones.
WebBrowser.maybeCompleteAuthSession();

// Paystack sends the browser back here (venducustomer://payment-return?reference=...).
// Usually the payment screen catches it first; if the app was reopened instead,
// we hand the reference to the payment screen so it can confirm the payment.
export default function PaymentReturn() {
  const { reference } = useLocalSearchParams<{ reference?: string }>();
  const router = useRouter();

  useEffect(() => {
    if (reference) router.replace({ pathname: "/payment", params: { reference } });
    else router.replace("/orders");
  }, [reference, router]);

  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.heroBg }}>
      <ActivityIndicator color={colors.white} />
    </View>
  );
}