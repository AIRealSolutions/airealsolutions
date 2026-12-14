import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("signshopsoftware");

export default function Page() {
  return <ProductPage slug="signshopsoftware" />;
}
