import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("paradesoftware");

export default function Page() {
  return <ProductPage slug="paradesoftware" />;
}
