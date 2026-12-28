import { CommonModule } from '@angular/common';
import { Component, HostListener, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { IconsComponent } from './components/icons/icons.component';
import { LogoComponent } from './components/logo/logo.component';
import { MenuComponent } from './components/menu/menu.component';
import { SearchComponent } from './components/search/search.component';
import { City, LocationService } from '../location/location.service';
import { CatalogComponent } from './components/catalog/catalog.component';

@Component({
  selector: 'app-header',
  imports: [
    CommonModule,
    FormsModule,
    LogoComponent,
    MenuComponent,
    SearchComponent,
    CatalogComponent,
    IconsComponent,
  ],
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.scss'],
})
export class HeaderComponent implements OnInit {
  mobileMenuOpen = false;

  constructor(
    private authService: AuthService,
    private router: Router,
    public locationService: LocationService,
  ) { }

  city$!: typeof this.locationService.city$;
  detectedCity$!: typeof this.locationService.detectedCity$;
  showCityModal$!: typeof this.locationService.showCityModal$;
  currentSession$!: typeof this.locationService.currentSession$;

cityName: string = '';

async ngOnInit() {
  await this.locationService.init();
  
  this.city$ = this.locationService.city$; 
  
  this.city$.subscribe(city => {
    this.cityName = city?.name || '';
  });
  
  this.detectedCity$ = this.locationService.detectedCity$;
  this.currentSession$ = this.locationService.currentSession$;
}

  openCityListModal() {
    this.locationService.showCityModal$.next(true)
  }
  setCity(city: City) {
    this.locationService.setCity(city);
  }
  confirmCity() {
    this.locationService.confirmCity();
  }

  goHome() {
    this.router.navigate(['/']);
  }

  toggleMobileMenu() {
    this.mobileMenuOpen = !this.mobileMenuOpen;
  }

  getAuth() {
    this.authService.changeVisible(true);
  }

  @HostListener('window:scroll', [])
  onWindowScroll() {
    const header = document.querySelector(
      '.header__content__top',
    ) as HTMLElement;
    const header_bottom = document.querySelector(
      '.header__content__bottom',
    ) as HTMLElement;

    if (window.scrollY === 0) {
      header.classList.remove('sticked');
      header_bottom.classList.remove('sticked');
    } else if (window.scrollY > 10) {
      header.classList.add('sticked');
      header_bottom.classList.add('sticked');
    }
  }

}
