import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, OnDestroy, OnChanges, SimpleChanges, inject, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ProductGalleryComponent } from '../../../core/ui/product-gallery/product-gallery.component';
import { CleanArrayLinkPipe } from '../../../core/pipes/clear-url';
import { BasketsService } from '../../../core/api/baskets.service';
import { StorageUtils } from '../../../../utils/storage.utils';
import { localStorageEnvironment, memoryCacheEnvironment } from '../../../../environment';
import { take } from 'rxjs';
import { ProductFavoriteService } from '../../../core/api/product-favorite.service';
import { UserApiService } from '../../../core/api/user.service';
import { AuthService } from '../../../core/services/auth.service';
import { ProductsService } from '../../../core/services/products.service';
import { ProductPackingSelectorComponent } from '../../../core/ui/product-packing-selector/product-packing-selector.component';

interface BreadCrumb {
  id: string;
  name: string;
  superCategoryId: string | null;
}

interface Basket {
  id: string;
  name: string;
  isActiveBasket?: boolean;
}

@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    ProductGalleryComponent,
    CleanArrayLinkPipe,
    ProductPackingSelectorComponent
  ],
  templateUrl: './product-card.component.html',
  styleUrls: ['./product-card.component.scss'],
})
export class ProductCardComponent implements OnInit, OnChanges {
  @Input() productData!: any;
  @Input() breadCrumbs: BreadCrumb[] = [];

  selectedQuantity: number = 0;
  showAvailability: boolean = false;
  showBasketDetailsPopup: boolean = false;
  showBasketPopup: boolean = false;
  quantitySelectorVisible: boolean = false;

  filteredBaskets: any[] = [];
  basketSearchTerm: string = '';

  private userApiService = inject(UserApiService);

  constructor(
    private basketsService: BasketsService,
    private authService: AuthService,
    private productFavoriteService: ProductFavoriteService,
    private productsService: ProductsService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit() {
    this.initQuantity();
    this.checkProductInBaskets();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['productData']) {
      const currentValue = changes['productData'].currentValue;
      const previousValue = changes['productData'].previousValue;

      if (currentValue && previousValue &&
        currentValue.productBarCode && previousValue.productBarCode &&
        currentValue.productBarCode.id !== previousValue.productBarCode.id) {
        this.refreshProductData();
      }
      this.checkProductInBaskets();
    }
  }

  get activeBasketId(): string | null {
    const baskets: any = StorageUtils.getMemoryCache(
      memoryCacheEnvironment.baskets.key,
    );
    if (!baskets || !Array.isArray(baskets)) {
      return null;
    }

    const activeBasket = baskets.find(basket => basket.isActiveBasket === true);
    return activeBasket?.id ?? null;
  }

  get sortedRemains() {
    return [...(this.productData?.remains || [])]
      .filter(store => store.productPlaceName != null)
      .sort((a, b) => b.count - a.count);
  }

  public get baskets(): any | null {
    const baskets: any = StorageUtils.getMemoryCache(
      memoryCacheEnvironment.baskets.key,
    );
    this.filteredBaskets = baskets;
    return baskets;
  }

  validateQuantity(): void {
    // Сохраняем предыдущее значение для сравнения
    const previousQuantity = this.selectedQuantity;

    // Валидация минимального значения
    if (this.selectedQuantity < 1) {
      this.selectedQuantity = 1;
    }

    // Валидация максимального значения
    const maxQuantity = 9999; // или другое ограничение
    if (this.selectedQuantity > maxQuantity) {
      this.selectedQuantity = maxQuantity;
      this.showNotification(`Максимальное количество: ${maxQuantity}`, 'warning');
    }


  }

  // Проверяем, есть ли товар в активной корзине
  isInActiveBasket(): boolean {
    const activeBasketId = this.activeBasketId;
    if (!activeBasketId || !this.productData?.userBaskets) return false;

    return this.productData.userBaskets.some((item: any) =>
      item.userBasketId === activeBasketId
    );
  }


  // Общая сумма всех корзин
  calculateTotalBasketsSum(): number {
    if (!this.productData?.userBaskets) return 0;
    return this.productData.userBaskets.reduce((sum: number, item: any) => sum + item.totalCost, 0);
  }

  // Получаем количество товара в активной корзине
  getActiveBasketCount(): number {
    const activeBasketId = this.activeBasketId;
    if (!activeBasketId || !this.productData?.userBaskets) return 0;

    const item = this.productData.userBaskets.find((item: any) =>
      item.userBasketId === activeBasketId
    );

    return item ? item.count : 0;
  }

  // Проверяем, есть ли товар в каких-либо корзинах
  hasProductInBaskets(): boolean {
    return this.productData?.userBaskets && this.productData.userBaskets.length > 0;
  }

  // Получаем общее количество товара во всех корзинах
  getTotalProductCount(): number {
    if (!this.productData?.userBaskets) return 0;
    return this.productData.userBaskets.reduce((total: any, item: any) => total + item.count, 0);
  }

  // Получаем информацию о корзинах, где есть товар
  getProductBaskets(): any[] {
    if (!this.productData?.userBaskets) return [];
    return this.productData.userBaskets;
  }

  // Получаем название корзины по её ID
  getBasketName(basketId: string): string {
    const baskets = this.baskets;
    if (!baskets) return 'Корзина';
    const basket = baskets.find((b: any) => b.id === basketId);
    return basket?.name || 'Корзина';
  }

  // Проверяем наличие товара в корзинах и обновляем состояние
  private checkProductInBaskets(): void {
    if (this.productData && this.productData.countInActiveBasket && this.productData.countInActiveBasket > 0) {
      this.quantitySelectorVisible = true;
      this.selectedQuantity = this.getTotalProductCount();
    } else {
      this.selectedQuantity = 0;
      this.quantitySelectorVisible = false;
    }
    this.cdr.detectChanges();
  }


  //Выбор фасовки товара
  selectBarcode(idBarcode: string) { }

  // Обновляем количество товара в активной корзине
  updateActiveBasketQty(delta: number): void {
    const activeBasketId = this.activeBasketId;
    const authToken = StorageUtils.getLocalStorageCache(
      localStorageEnvironment.auth.key,
    );

    if (!authToken) {
      this.authService.changeVisible(true);
      return;
    }

    if (!activeBasketId) return;
    const currentCount = this.getActiveBasketCount();
    const newCount = currentCount + delta;

    if (newCount <= 0) {
      this.removeFromBasket(activeBasketId);
      return;
    }

    this.basketsService
      .changeProductFromBasket(activeBasketId, this.productData.productBarCode.id, newCount)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.loadUpdatedProductData();
          this.userApiService.getOperativeInfo();
          this.showNotification('Количество обновлено', 'success');
        },
        error: (err) => { }
      });
  }
  // Обновляем количество из поля ввода
  updateActiveBasketQtyFromInput(event: any): void {
    const value = parseInt(event.target.value, 10);
    if (isNaN(value) || value < 1) return;

    const activeBasketId = this.activeBasketId;
    if (!activeBasketId) return;

    // Используем changeProductFromBasket вместо addProduct
    this.basketsService
      .changeProductFromBasket(activeBasketId, this.productData.productBarCode.id, value)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.loadUpdatedProductData();
          this.userApiService.getOperativeInfo();
          this.showNotification('Количество обновлено', 'success');
        },
        error: (err) => { }
      });
  }


  // Обновление количества в конкретной корзине
  updateBasketItemQuantity(basketId: string, delta: number): void {
    const item = this.getBasketItem(basketId);
    if (!item) return;

    const newCount = item.count + delta;

    if (newCount <= 0) {
      this.removeFromBasket(basketId);
      return;
    }

    // Используем changeProductFromBasket вместо addProduct
    this.basketsService.changeProductFromBasket(basketId, this.productData.productBarCode.id, newCount)
      .pipe(take(1)).subscribe({
        next: () => {
          this.loadUpdatedProductData();
          this.userApiService.getOperativeInfo();
          this.showNotification('Количество обновлено', 'success');
        },
        error: (err) => { }
      });
  }


  // Получить элемент корзины для конкретной корзины
  getBasketItem(basketId: string): any {
    if (!this.productData?.userBaskets) return null;
    return this.productData.userBaskets.find((item: any) => item.userBasketId === basketId);
  }

  // Проверить, есть ли товар в конкретной корзине
  isProductInBasket(basketId: string): boolean {
    return !!this.getBasketItem(basketId);
  }

  // Добавление в конкретную корзину
  addToSpecificBasket(basketId: string): void {
    const authToken = StorageUtils.getLocalStorageCache(
      localStorageEnvironment.auth.key,
    );

    if (!authToken) {
      this.authService.changeVisible(true);
      return;
    }

    this.basketsService.addProduct({
      productId: this.productData.productBarCode.id,
      basketId: basketId,
      count: this.selectedQuantity
    }).pipe(take(1)).subscribe({
      next: () => {
        this.loadUpdatedProductData();
        this.userApiService.getOperativeInfo();
        this.showBasketPopup = false;
        this.showNotification('Товар добавлен в корзину', 'success');
      },
      error: (err) => { }
    });
  }

  // Удаление из конкретной корзины
  removeFromBasket(basketId: any): void {
    const basket = this.baskets?.find((b: any) => b.id === basketId);

    this.basketsService.changeProductFromBasket(basketId, this.productData.productBarCode.id, 0)
      .pipe(take(1)).subscribe({
        next: () => {
          this.loadUpdatedProductData();
          this.userApiService.getOperativeInfo();
          this.showNotification(`Товар удален из корзины "${basket?.name || ''}"`, 'success');
          if (basketId == this.activeBasketId) {
            this.selectedQuantity = 0;
          }
        },
        error: (err) => { }
      });
  }

  // Создание новой корзины
  createNewBasket(): void {
    const basketName = prompt('Введите название новой корзины:', 'Новая корзина');
    if (!basketName) return;

    this.basketsService.createBasket({
      name: basketName,
      products: []
    }).subscribe({
      next: (newBasket) => {
        this.loadUpdatedProductData();
        this.showNotification(`Корзина "${basketName}" создана`, 'success');
      },
      error: (err) => { }
    });
  }

  // Загружаем обновленные данные товара
  private loadUpdatedProductData(): void {
    this.productsService.getById(this.productData.productBarCode.id).subscribe((values: any) => {
      this.productData = values.data;
      setTimeout(() => {
        this.checkProductInBaskets();
      }, 100);
    });
  }

  increaseQty(): void {
    this.selectedQuantity++;
  }

  decreaseQty(): void {
    if (this.selectedQuantity > 1) {
      this.selectedQuantity--;
    }
  }

  getAvailableStoresCount(): number {
    if (!this.productData?.remains) return 0;
    return this.productData.remains.filter((store: any) => store.count > 0).length;
  }

  toggleAvailability(): void {
    this.showAvailability = !this.showAvailability;
  }

  toggleBasketPopup(event: MouseEvent): void {
    event.stopPropagation();
    this.showBasketPopup = !this.showBasketPopup;
  }

  closeBasketPopup(): void {
    this.showBasketPopup = false;
  }

  toggleBasketDetailsPopup(event: MouseEvent): void {
    event.stopPropagation();
    this.showBasketDetailsPopup = !this.showBasketDetailsPopup;
  }

  // Поиск корзин
  filterBaskets(event: any): void {
    this.basketSearchTerm = event.target.value.toLowerCase();
    this.filteredBaskets = this.baskets.filter((basket: any) =>
      basket.name.toLowerCase().includes(this.basketSearchTerm)
    );
  }

  get sortedBaskets(): any[] {
    if (!this.filteredBaskets) return [];

    return [...this.filteredBaskets].sort((a, b) => {
      if (a.isActiveBasket && !b.isActiveBasket) return -1;
      if (!a.isActiveBasket && b.isActiveBasket) return 1;

      const aHasProduct = this.isProductInBasket(a.id);
      const bHasProduct = this.isProductInBasket(b.id);

      if (aHasProduct && !bHasProduct) return -1;
      if (!aHasProduct && bHasProduct) return 1;

      return a.name.localeCompare(b.name);
    });
  }

  initQuantity() {
    if (this.productData?.packCount) {
      this.selectedQuantity = this.productData.packCount;
    }
  }

  copyArticle(): void {
    if (!this.productData?.article) return;

    navigator.clipboard.writeText(this.productData.article)
      .then(() => {
        this.showNotification('Артикул скопирован!', 'success');
      })
      .catch((err) => {
        this.showNotification('Не удалось скопировать артикул', 'error');
      });
  }

  toggleFavorite(): void {
    const authToken = StorageUtils.getLocalStorageCache(
      localStorageEnvironment.auth.key,
    );

    if (!authToken) {
      this.authService.changeVisible(true);
      return;
    }

    this.productFavoriteService
      .addToFavorites(this.productData.productBarCode.id)
      .subscribe({
        next: (value: any) => {
          this.productData.isFavorite = !this.productData.isFavorite;
          this.userApiService.getOperativeInfo();
          this.showNotification(
            this.productData.isFavorite ? 'Товар добавлен в избранное' : 'Товар удален из избранного',
            'success'
          );
        },
        error: (error) => { }
      });
  }

  private refreshProductData(): void {
    setTimeout(() => {
      this.checkProductInBaskets();
      this.showBasketDetailsPopup = false;
    }, 100);
  }

  private showNotification(message: string, type: 'success' | 'error' | 'warning'): void {
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      padding: 12px 20px;
      background: ${type === 'success' ? '#10b981' : type === 'error' ? '#ef4444' : '#f59e0b'};
      color: white;
      border-radius: 8px;
      z-index: 9999;
      animation: slideIn 0.3s ease;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    `;

    document.body.appendChild(notification);

    setTimeout(() => {
      notification.style.animation = 'slideOut 0.3s ease';
      setTimeout(() => notification.remove(), 300);
    }, 3000);
  }



  // В компоненте ProductCardComponent добавляем методы:

  // Получаем активную акцию (первую не удалённую)
  getActivePromoOrder(): any | null {
    if (!this.productData?.promoOrders || !Array.isArray(this.productData.promoOrders)) {
      return null;
    }
    return this.productData.promoOrders.find((p: any) =>
      !p.isDeleted && p.isUse !== false && p.salePercent > 0
    ) || null;
  }

  getActivePromo(): any | null {
    if (!this.productData?.promoOrders || !Array.isArray(this.productData.promoOrders)) {
      return null;
    }

    return this.productData.promoOrders.find((p: any) =>
      !p.isDeleted && p.isUse !== false
    ) || null;
  }


  // Проверяем, есть ли скидка
  hasDiscount(): boolean {
    const promo = this.getActivePromo();
    if (!promo) return false;

    if (this.getDisplayOldPrice > this.productData.viewPrice) return true
    return false
  }

  // Цена для отображения (рассчитываем вручную, если нужно)
  get getDisplayPrice(): number {
    if (this.hasDiscount()) {
      if (this.productData.viewPrice > this.productData.viewPriceSale) return this.productData.viewPriceSale;
      if (this.productData.viewPrice < this.productData.viewPriceSale) return this.productData.viewPrice;
    }
    return this.productData.viewPrice;
  }

  get getDisplayOldPrice(): number {
    switch (this.productData.viewPriceType) {
      case 0: return this.productData.retailPrice;
      case 1: return this.productData.retailPriceDest;
      case 2: return this.productData.wholesalePrice;
      case 3: return this.productData.wholesalePriceDest;

    }
    return this.productData.retailPrice
  }



  // Расчет процента скидки для бейджа
  getDiscountPercent(): number {
    if (!this.hasDiscount()) return 0;
    return Math.round((1 - this.productData.viewPriceSale / this.productData.viewPrice) * 100);
  }


  hasWholesaleDiscount(): boolean {
    if (this.hasDiscount() || (this.productData.viewPriceType != 2 && this.productData.viewPriceType != 3)) return false;
    return true;
  }

  getDisplayWholesalePrice() {
    switch (this.productData.viewPriceType) {
      case 2: return this.productData.retailPrice;
      case 3: return this.productData.retailPriceDest;
    }
    return this.productData.retailPriceDest;
  }

  // Цвет бейджа акции
  getPromoBadgeColor(): string {
    const promo = this.getActivePromoOrder();
    if (promo?.tagColor && /^#[0-9A-F]{6}$/i.test(promo.tagColor)) {
      return promo.tagColor;
    }
    return '#ef4444'; // Дефолтный красный
  }

  // Текст бейджа
  getPromoBadgeText(): string {
    const promo = this.getActivePromoOrder();
    if (!promo) return '';

    const percent = this.getDiscountPercent();
    const tag = promo.tagAbb?.trim().toUpperCase();

    return tag ? `${tag} −${percent}%` : `−${percent}%`;
  }

  // Цена за единицу (с учётом скидки)
  getUnitPriceWithPromo(): number {
    const coefficient = this.productData.productBarCode?.coefficient || 1;
    return this.getDisplayPrice / coefficient;
  }

  // Цена за упаковку (с учётом скидки)
  getPackPriceWithPromo(): number {
    return this.getDisplayPrice;
  }

  // Обновляем getTotalPrice()
  getTotalPrice(): number {
    return this.getDisplayPrice * (this.selectedQuantity || 1);
  }
  // Старая цена (для зачёркивания)
  getOriginalPrice(): number {
    return this.productData.retailPrice || this.productData.viewPrice || 0;
  }

  // Расчет процента скидки (для отображения)
  calculateDiscount(): number {
    if (!this.hasDiscount()) return 0;

    const original = this.productData.viewPrice;
    const sale = this.productData.viewPriceSale;

    return Math.round((1 - sale / original) * 100);
  }

  // Получаем цвет тега акции
  getPromoTagColor(tagColor: string | null | undefined): string {
    // Дефолтные цвета для известных значений
    const colorMap: Record<string, string> = {
      'test': 'linear-gradient(135deg, #8b5cf6, #7c3aed)',      // фиолетовый
      'sale': 'linear-gradient(135deg, #ef4444, #dc2626)',      // красный
      'new': 'linear-gradient(135deg, #10b981, #059669)',       // зелёный
      'hit': 'linear-gradient(135deg, #f59e0b, #d97706)',       // оранжевый
      'promo': 'linear-gradient(135deg, #3b82f6, #2563eb)',     // синий
    };

    if (tagColor && colorMap[tagColor.toLowerCase()]) {
      return colorMap[tagColor.toLowerCase()];
    }

    // Дефолтный градиент, если цвет не распознан
    return 'linear-gradient(135deg, #ef4444, #f97316)';
  }

  // Расчет процента заполнения лимита
  getPromoLimitPercent(promo: any): number {
    if (!promo?.productCountSailLimit || promo.productCountSailLimit <= 0) return 0;

    const sold = promo.productCountAlreadySailed || 0;
    const limit = promo.productCountSailLimit;

    return Math.min((sold / limit) * 100, 100);
  }


}