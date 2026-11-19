import { Redirect } from "expo-router";

export default function CartRoute() {
  return <Redirect href="/order?cart=1" />;
}