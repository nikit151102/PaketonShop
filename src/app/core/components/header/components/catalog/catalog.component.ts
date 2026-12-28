import {
  Component,
  ElementRef,
  HostListener,
  OnInit,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Router } from '@angular/router';
import { ProductSubCategory, ProductCategoryService, ProductCategory, ProductNiche } from '../../../../api/product-category.service';


type CatalogItem = {
  id: string;
  name: string;
  kind: 'category' | 'niche';
  subCategories: ProductSubCategory[];
  imageInstanceLink?: string | null;
};

@Component({
  selector: 'app-catalog',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './catalog.component.html',
  styleUrl: './catalog.component.scss'
})
export class CatalogComponent implements OnInit {
  isOpen = false;
  mobileShowSubcategories = false;
  isLoading = false;
  errorMessage = '';
  selectedItem: CatalogItem | null = null;
  items: CatalogItem[] = [];
  activeSubCategory: ProductSubCategory | null = null;
  private readonly loadedCategoryIds = new Set<string>();
  private readonly loadingCategoryIds = new Set<string>();

  constructor(
    private elementRef: ElementRef<HTMLElement>,
    private categoryService: ProductCategoryService,
    private router: Router
  ) { }

  ngOnInit(): void {
    this.loadCatalog();
  }

  get selectedSubCategories(): ProductSubCategory[] {
    return this.selectedItem?.subCategories ?? [];
  }

  toggleCatalog(event: MouseEvent): void {
    event.stopPropagation();
    this.isOpen = !this.isOpen;
    if (this.isOpen) {
      this.mobileShowSubcategories = false;
      if (!this.items.length) this.loadCatalog();
    }
  }

  closeCatalog(): void {
    this.isOpen = false;
    this.mobileShowSubcategories = false;
    this.activeSubCategory = null;
  }

  selectItem(item: CatalogItem): void {
    this.selectedItem = item;
    this.mobileShowSubcategories = true;
    this.activeSubCategory = null;

    if (item.kind === 'category' && !this.loadedCategoryIds.has(item.id)) {
      this.loadCategoryDetails(item, true);
      return;
    }

    if (!item.subCategories?.length) {
      this.navigateToCategory(item.id, item.name);
    }
  }

  backToCategories(): void {
    this.mobileShowSubcategories = false;
  }

  selectSubCategory(subCategory: ProductSubCategory): void {
    // Подкатегория открывается как отдельная страница каталога.
    this.navigateToCategory(subCategory.id, subCategory.name);
  }

  openSelectedItem(): void {
    if (!this.selectedItem) return;

    const item = this.selectedItem;
    if (item.kind === 'category' && !this.loadedCategoryIds.has(item.id)) {
      this.loadCategoryDetails(item, true);
      return;
    }

    if (!item.subCategories.length) {
      this.navigateToCategory(item.id, item.name);
    }
  }

  private loadCategoryDetails(item: CatalogItem, navigateIfLeaf = true): void {
    if (this.loadingCategoryIds.has(item.id)) return;

    this.loadingCategoryIds.add(item.id);
    this.categoryService.getCategoryById(item.id).pipe(
      catchError(() => of(null))
    ).subscribe((details: any) => {
      this.loadingCategoryIds.delete(item.id);
      this.loadedCategoryIds.add(item.id);

      const subCategories = details
        ? [...(details.subCategories ?? [])]
          .sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0))
        : item.subCategories;
      const updatedItem: CatalogItem = { ...item, subCategories };

      if (this.selectedItem?.id === item.id) {
        this.selectedItem = updatedItem;
      }

      if (navigateIfLeaf && !subCategories.length) {
        this.navigateToCategory(item.id, item.name);
      }
    });
  }

  public navigateToCategory(id: string, name: string): void {
    this.closeCatalog();
    this.router.navigate(['/category', id], {
      state: { categoryName: name }
    });
  }

  trackById(_: number, item: { id: string }): string {
    return item.id;
  }

  private loadCatalog(): void {
    this.isLoading = true;
    this.errorMessage = '';

    forkJoin({
      categories: this.categoryService.getFirstLevelCategories().pipe(
        catchError(() => of([] as ProductCategory[]))
      ),
      niches: this.categoryService.getNiches().pipe(
        catchError(() => of([] as ProductNiche[]))
      )
    }).subscribe({
      next: ({ categories, niches }) => {
        const categoryItems: CatalogItem[] = categories.map(
          (category: ProductCategory) => ({
            id: category.id,
            name: category.name,
            kind: 'category',
            imageInstanceLink: category.imageInstanceLink,
            subCategories: [...(category.subCategories ?? [])]
              .sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0))
          })
        );

        const nicheItems: CatalogItem[] = niches.map(
          (niche: ProductNiche) => ({
            id: niche.id,
            name: niche.name,
            kind: 'niche',
            subCategories: [...(niche.subCategories ?? [])]
              .sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0))
          })
        );

        this.items = [...categoryItems, ...nicheItems];
        this.selectedItem = this.items[0] ?? null;
        this.isLoading = false;

        if (!this.items.length) {
          this.errorMessage = 'Категории пока недоступны.';
        }
      },
      error: () => {
        this.isLoading = false;
        this.errorMessage = 'Не удалось загрузить каталог. Попробуйте ещё раз.';
      }
    });
  }

  retry(): void {
    this.loadCatalog();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.isOpen && !this.elementRef.nativeElement.contains(event.target as Node)) {
      this.closeCatalog();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeCatalog();
  }

  previewItem(item: CatalogItem): void {
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches) {
      return;
    }
    if (this.selectedItem?.id === item.id) {
      return;
    }

    this.selectedItem = item;
    this.activeSubCategory = null;
  }

}
