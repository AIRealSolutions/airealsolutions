import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("consignmentaiagent");

export default function Page() {
  return <ProductPage slug="consignmentaiagent" />;
}
