export interface ExperienceItem {
  id:        number
  key:       string
  name:      string
  images:    string[]
  fullPrice: number
  unit:      string
  maxQty:    number
  minQty?:   number
}

export const RENTAL_ITEMS: ExperienceItem[] = [
  { id: 1, key: 'serpentine-table',    name: 'Serpentine Table',        images: ['/rental/rental1.jpg'], fullPrice: 300, unit: 'item',  maxQty: 1  },
  { id: 2, key: 'chiavari-chairs',     name: 'Chiavari Chairs',         images: ['/rental/rental2.jpg'], fullPrice: 5,   unit: 'chair', maxQty: 40, minQty: 10 },
  { id: 3, key: 'grad-marquee',        name: 'Grad Marquee Letters',    images: ['/rental/rental3.jpg'], fullPrice: 150, unit: 'item',  maxQty: 1  },
  { id: 4, key: 'velvet-loveseat',     name: 'Velvet Loveseat',         images: ['/rental/rental4.png'], fullPrice: 75,  unit: 'item',  maxQty: 1  },
  { id: 5, key: 'backdrop-stand',      name: 'Backdrop Stand',          images: ['/rental/rental5.png'], fullPrice: 50,  unit: 'item',  maxQty: 1  },
  { id: 6, key: 'cylinder-pedestals',  name: 'Cylinder Pedestals',      images: ['/rental/rental6.png'], fullPrice: 100, unit: 'item',  maxQty: 1  },
  { id: 7, key: 'gold-geo-stands',     name: 'Gold Geometric Stands',   images: ['/rental/rental7.png'], fullPrice: 60,  unit: 'item',  maxQty: 1  },
  { id: 8, key: 'gold-cocktail-tables',name: 'Gold Cocktail Tables',    images: ['/rental/rental8.png'], fullPrice: 60,  unit: 'item',  maxQty: 1  },
  { id: 9, key: 'white-box-pedestals', name: 'White Box Pedestals',     images: ['/rental/rental9.png'], fullPrice: 60,  unit: 'item',  maxQty: 1  },
  { id: 10, key: 'wave-drape-set',     name: 'Wave-Shaped Stand Set with Ivory Drape Set', images: ['/rental/rental10.jpg'], fullPrice: 200, unit: 'item', maxQty: 1 },
  { id: 11, key: 'pipe-drape-stand',   name: 'Pipe & Drape Backdrop Stand (Adjustable 8ft–20ft)', images: ['/rental/rental11.jpg'], fullPrice: 40, unit: 'item', maxQty: 6 },
  { id: 12, key: '3d-backdrop-panel',  name: '1 Piece 3D Backdrop Panel',  images: ['/rental/rental12.jpg'], fullPrice: 100, unit: 'item', maxQty: 1 },
  { id: 13, key: 'backdrop-wood-panels', name: 'Backdrop Wooden Panels',          images: ['/rental/rental13.jpg'], fullPrice: 70,  unit: 'item', maxQty: 1 },
  { id: 14, key: 'backdrop-ivory-drape',         name: 'Backdrop Stand with Ivory Drapery',           images: ['/rental/rental14.png'], fullPrice: 200, unit: 'item', maxQty: 1 },
  { id: 15, key: 'backdrop-ivory-drape-premium', name: 'Backdrop Stand with Ivory Drapery (Premium)',                        images: ['/rental/rental15.png'], fullPrice: 300, unit: 'item', maxQty: 1 },
  { id: 16, key: 'loveseat-couch-rental',        name: 'Loveseat Couch Rental – Bridal Shower, Baby Shower, Event Decor', images: ['/rental/rental16.png'], fullPrice: 200, unit: 'item', maxQty: 1 },
  { id: 17, key: '3d-backdrop-panel-7ft',     name: '3D Backdrop Panel (7ft x 7ft)',     images: ['/rental/rental17.jpg'], fullPrice: 200, unit: 'item', maxQty: 1 },
  { id: 18, key: 'beige-velvet-loveseat',  name: 'Beige Velvet Loveseat', images: ['/rental/rental18.jpg'], fullPrice: 50,  unit: 'item', maxQty: 2 },
  { id: 19, key: 'bride-groom-chairs',     name: 'Wedding – 2pcs Luxury Gold and White Bride and Groom Chairs', images: ['/rental/rental19.jpg'], fullPrice: 100, unit: 'item', maxQty: 1 },
  { id: 20, key: 'white-floral-runner-6ft', name: '6ft White Floral Runner', images: ['/rental/rental20.jpg'], fullPrice: 40, unit: 'item', maxQty: 14 },
  { id: 21, key: 'semicircle-backdrop-drape', name: '4pcs – Semicircular Wedding Backdrop Metal Frame with Drape',    images: ['/rental/rental21.jpg', '/rental/rental22.jpg'], fullPrice: 300, unit: 'item', maxQty: 1 },
  { id: 22, key: 'semicircle-backdrop-frame', name: '4pcs – Semicircular Wedding Backdrop Metal Frame without Drape', images: ['/rental/rental22.jpg'], fullPrice: 200, unit: 'item', maxQty: 1 },
  { id: 23, key: 'rgb-led-stage-light', name: 'RGB LED Stage Light', images: ['/rental/rental23.png'], fullPrice: 15, unit: 'item', maxQty: 2 },
]
