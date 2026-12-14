import ProductPage, { productMetadata } from "../lib/products/ProductPage";

export const metadata = productMetadata("financialadvisoraiagent");

export default function Page() {
  return <ProductPage slug="financialadvisoraiagent" />;
}
