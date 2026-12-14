import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("cardetailingaiagent");

export default function Page() {
  return <ProductPage slug="cardetailingaiagent" />;
}
