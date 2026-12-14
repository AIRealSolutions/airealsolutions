import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("junkremovalaiagent");

export default function Page() {
  return <ProductPage slug="junkremovalaiagent" />;
}
