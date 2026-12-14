import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("realestateaiagent");

export default function Page() {
  return <ProductPage slug="realestateaiagent" />;
}
