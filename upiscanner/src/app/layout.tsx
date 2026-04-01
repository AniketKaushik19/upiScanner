import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "UPI QR Scanner – Extract UPI ID from any QR Code",
  description:
    "Upload any UPI QR code image and instantly extract the UPI payment ID. Supports GPay, PhonePe, Paytm, BHIM, and all major UPI apps.",
  keywords: ["UPI QR code", "UPI ID extractor", "GPay QR", "PhonePe QR", "Paytm QR", "scan UPI QR"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
