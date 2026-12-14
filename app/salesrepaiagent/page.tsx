import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("salesrepaiagent");

export default function Page() {
  return <ProductPage slug="salesrepaiagent" />;
}
