import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("ecommerceaiagent");

export default function Page() {
  return <ProductPage slug="ecommerceaiagent" />;
}
