import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("landscapingaiagent");

export default function Page() {
  return <ProductPage slug="landscapingaiagent" />;
}
