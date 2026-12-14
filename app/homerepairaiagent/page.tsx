import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("homerepairaiagent");

export default function Page() {
  return <ProductPage slug="homerepairaiagent" />;
}
