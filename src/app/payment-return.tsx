import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { colors } from "../constants/vendu";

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