export type ProductCategory =
  | 'Living Room'
  | 'Kitchen'
  | 'Appliances'
  | 'Bedroom'
  | 'Electronics'
  | 'Office'
  | 'Dining'
  | 'Decor';

export type ProductCondition = 'Mint' | 'Neatly Used' | 'Refurbished' | 'Fair';

export interface Product {
  id: string;
  slug: string;
  name: string;
  category: ProductCategory;
  condition: ProductCondition;
  price: number;
  originalPrice?: number;
  stock: number;
  description: string;
  highlights?: string[];
  imageUrls?: string[];
  visualKey?: string;
  featured?: boolean;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  slug: string;
  name: string;
  category: ProductCategory;
  condition: ProductCondition;
  price: number;
  quantity: number;
  maxStock: number;
  imageUrl?: string;
  visualKey?: string;
}

export type PaymentMethod = 'buy_now' | 'pay_small_small' | 'bnpl';
export type InstallmentFrequency = 'daily' | 'weekly' | 'monthly';

export type OrderStatus = 'pending' | 'processing' | 'ready_for_pickup' | 'delivered' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'partial' | 'paid' | 'failed' | 'refunded';
export type FinancingStatus =
  | 'not_applicable'
  | 'application_submitted'
  | 'under_review'
  | 'approved'
  | 'declined'
  | 'settled';

export interface Order {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  items: Array<{
    productId: string;
    name: string;
    price: number;
    quantity: number;
  }>;
  totalAmount: number;
  amountPaid: number;
  balanceRemaining: number;
  paymentMethod: PaymentMethod;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  financingStatus: FinancingStatus;
  bnplProviderNote?: string;
  installmentPlanId?: string;
  lastPaystackReference?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreInstallmentPlan {
  id: string;
  orderId: string;
  userId: string;
  customerName?: string;
  customerEmail?: string;
  totalAmount: number;
  amountPaid: number;
  balanceRemaining: number;
  frequency: InstallmentFrequency;
  installmentAmount: number;
  totalInstallments: number;
  paidInstallments: number;
  estimatedCompletionDate: string;
  nextDueDate?: string;
  status: 'active' | 'completed' | 'defaulted' | 'cancelled';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PropertyListingType = 'sale' | 'rent';
export type PropertyType = 'Duplex' | 'Apartment' | 'Bungalow' | 'Land' | 'Commercial' | 'Terrace';
export type PropertyAvailability = 'available' | 'reserved' | 'sold' | 'rented';

export interface Property {
  id: string;
  slug: string;
  title: string;
  listingType: PropertyListingType;
  propertyType: PropertyType;
  location: string;
  price: number;
  inspectionFee: number;
  requiredDeposit: number;
  allowInstallments: boolean;
  defaultFrequency?: InstallmentFrequency;
  defaultInstallmentAmount?: number;
  defaultDurationCount?: number;
  bedrooms: number;
  bathrooms: number;
  sizeSqm?: number;
  availability: PropertyAvailability;
  reservedByUserId?: string;
  description: string;
  features?: string[];
  amenities?: string[];
  imageUrls?: string[];
  visualKey?: string;
  agentName: string;
  agentPhone: string;
  featured?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InspectionBooking {
  id: string;
  propertyId: string;
  propertyTitle: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  preferredDate: string;
  preferredTime: string;
  inspectionFee: number;
  feePaymentStatus: 'free' | 'unpaid' | 'paid';
  paystackReference?: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rescheduled' | 'rejected' | 'completed';
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PropertyReservation {
  id: string;
  propertyId: string;
  propertyTitle: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  totalPrice: number;
  requiredDeposit: number;
  amountPaid: number;
  balanceRemaining: number;
  paymentMode: 'deposit_only' | 'installment_plan' | 'full_payment';
  frequency?: InstallmentFrequency;
  installmentAmount?: number;
  durationCount?: number;
  nextDueDate?: string;
  reservationStatus: 'pending_deposit' | 'pending_approval' | 'approved' | 'rejected' | 'completed' | 'cancelled';
  paymentStatus: 'unpaid' | 'deposit_paid' | 'in_progress' | 'fully_paid';
  lastPaystackReference?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PaymentPurpose =
  | 'store_buy_now'
  | 'store_installment'
  | 'store_bnpl_downpayment'
  | 'property_inspection'
  | 'property_deposit'
  | 'property_installment'
  | 'property_full_payment';

export interface PaymentRecord {
  id: string;
  reference: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  division: 'store' | 'real_estate';
  purpose: PaymentPurpose;
  targetId: string;
  targetLabel: string;
  amount: number;
  currency: 'NGN';
  channel?: string;
  status: 'pending' | 'success' | 'failed' | 'abandoned';
  gatewayResponse?: string;
  verifiedByServer: boolean;
  receiptNumber: string;
  createdAt?: unknown;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  role: 'customer' | 'admin';
  createdAt?: unknown;
  updatedAt?: unknown;
}
