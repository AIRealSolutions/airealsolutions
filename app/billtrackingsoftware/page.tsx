import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("billtrackingsoftware");

export default function Page() {
  return <ProductPage slug="billtrackingsoftware" />;
}
