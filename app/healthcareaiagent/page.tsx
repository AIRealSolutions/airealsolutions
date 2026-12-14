import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("healthcareaiagent");

export default function Page() {
  return <ProductPage slug="healthcareaiagent" />;
}
