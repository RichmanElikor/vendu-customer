import { View } from "react-native";

export default function MapView({ style }: any) {
  return <View style={[style, { backgroundColor: "#EDE7FB" }]} />;
}

export const Circle = () => null;
export const Marker = () => null;
export const Polyline = () => null;