import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("constructionaiagent");

export default function Page() {
  return <ProductPage slug="constructionaiagent" />;
}
