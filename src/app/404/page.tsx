import type { Metadata } from "next";
import { NotFoundView } from "@/components/NotFoundView";

export const metadata: Metadata = {
  title: {
    absolute: "404 - Page Not Found | Khosla Stone Kidney & Surgical Centre",
  },
  description: "The requested page could not be found.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function FourOhFourPage() {
  return <NotFoundView />;
}
