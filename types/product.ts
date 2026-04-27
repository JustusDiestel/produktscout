export type ProductStatus =
  | "NEW"
  | "REVIEW"
  | "SELL"
  | "DO_NOT_SELL"
  | "WATCH";

export type Product = {
  id: string;
  groupId: string;

  title: string;
  description?: string;
  category?: string;    
  sourceUrl?: string;

  imageUris: string[];

  sellPrice?: number;
  buyPrice?: number;
  currency: string;

  status: ProductStatus;
  labels: string[];

  createdAt: string;
};

export type ProductGroup = {
  id: string;
  name: string;
  defaultCurrency: string;
  inviteCode: string;
  createdAt: string;
};