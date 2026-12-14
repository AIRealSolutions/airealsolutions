import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("clerksoftware");

export default function Page() {
  return <ProductPage slug="clerksoftware" />;
}
