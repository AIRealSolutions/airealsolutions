import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("realestateinvestoraiagent");

export default function Page() {
  return <ProductPage slug="realestateinvestoraiagent" />;
}
