import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("socialmediaaiagent");

export default function Page() {
  return <ProductPage slug="socialmediaaiagent" />;
}
