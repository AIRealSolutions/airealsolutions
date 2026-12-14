import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("petsittingaiagent");

export default function Page() {
  return <ProductPage slug="petsittingaiagent" />;
}
