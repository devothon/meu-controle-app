import {
  Banknote,
  Barcode,
  CreditCard,
  Home,
  QrCode,
  ShoppingBag,
  Sparkles,
  WalletCards,
} from 'lucide-react';
import { CategoryKey, PaymentMethod } from '../types';

export function CategoryIcon({
  category,
  className = 'w-5 h-5',
}: {
  category: CategoryKey;
  className?: string;
}) {
  switch (category) {
    case 'fixas':
      return <Home className={className} />;
    case 'rotina':
      return <ShoppingBag className={className} />;
    case 'lazer':
      return <Sparkles className={className} />;
  }
}

export function PaymentIcon({
  method,
  className = 'w-4 h-4',
}: {
  method: PaymentMethod;
  className?: string;
}) {
  switch (method) {
    case 'Pix':
      return <QrCode className={className} />;
    case 'Débito':
      return <CreditCard className={className} />;
    case 'Crédito':
      return <WalletCards className={className} />;
    case 'Dinheiro':
      return <Banknote className={className} />;
    case 'Boleto':
      return <Barcode className={className} />;
  }
}
