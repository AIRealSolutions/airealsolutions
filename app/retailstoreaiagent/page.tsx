import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("retailstoreaiagent");

export default function Page() {
  return <ProductPage slug="retailstoreaiagent" />;
}
