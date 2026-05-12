# External Product Integration Strategy

## Overview

Integrating with Flipkart, Myntra, and Ajio to show real product recommendations and earn affiliate commissions.

**Revenue Potential**: 2-6% commission on affiliate sales  
**Integration Method**: API + Web Scraping (fallback)  
**Sync Frequency**: Daily/Hourly catalog updates  
**Attribution Window**: 30 days

---

## 1. Flipkart Integration

### API Approach

#### Step 1: Get Flipkart Affiliate Account
```
1. Visit: https://affiliate.flipkart.com/
2. Sign up for affiliate program
3. Get API credentials:
   - Affiliate ID
   - API Token
   - Tracking ID
4. Store in AWS Secrets Manager
```

#### Step 2: API Documentation
```
Base URL: https://api.flipkart.com/v1/
Auth: API Token in header

Endpoints:
POST   /search/products
GET    /products/{product_id}
GET    /categories
POST   /inventory/check
```

#### Step 3: Search API Implementation
```python
# flipkart_service.py
import httpx
from typing import List, Dict

class FlipkartService:
    def __init__(self, api_token: str):
        self.api_token = api_token
        self.base_url = "https://api.flipkart.com/v1"
        self.client = httpx.AsyncClient(timeout=10)
    
    async def search_products(
        self,
        query: str,
        category: str = None,
        limit: int = 20
    ) -> List[Dict]:
        """
        Search products on Flipkart
        
        Args:
            query: Search query (e.g., "Blue Denim Shirt")
            category: Product category (shirt, pants, etc.)
            limit: Number of results
        
        Returns:
            List of product objects
        """
        headers = {
            "Authorization": f"Bearer {self.api_token}",
            "Content-Type": "application/json"
        }
        
        params = {
            "q": query,
            "category": category,
            "limit": limit,
            "fields": "id,name,price,image,rating,reviews,availability"
        }
        
        try:
            response = await self.client.post(
                f"{self.base_url}/search/products",
                json=params,
                headers=headers
            )
            response.raise_for_status()
            
            products = response.json()["products"]
            
            # Transform to our format
            return [
                {
                    "product_id": p["id"],
                    "name": p["name"],
                    "price": p["price"],
                    "image_url": p["image"],
                    "platform": "flipkart",
                    "affiliate_link": self._generate_affiliate_link(p["id"]),
                    "in_stock": p.get("availability") == "in_stock",
                    "rating": p.get("rating", 0),
                    "reviews": p.get("reviews", 0)
                }
                for p in products
            ]
        
        except httpx.HTTPStatusError as e:
            logger.error(f"Flipkart API error: {e}")
            return []
    
    def _generate_affiliate_link(self, product_id: str) -> str:
        """Generate affiliate link with tracking ID"""
        affiliate_id = os.getenv("FLIPKART_AFFILIATE_ID")
        tracking_id = os.getenv("FLIPKART_TRACKING_ID")
        
        return (
            f"https://affiliate.flipkart.com/click/"
            f"{affiliate_id}?"
            f"url=https://flipkart.com/p/{product_id}"
            f"&trackingId={tracking_id}"
        )
    
    async def check_inventory(self, product_id: str) -> Dict:
        """Check current stock status"""
        # Implementation
        pass
    
    async def get_product_details(self, product_id: str) -> Dict:
        """Get detailed product information"""
        # Implementation
        pass
```

---

## 2. Myntra Integration

### API Approach

#### Step 1: Get Myntra Affiliate Account
```
1. Visit: https://www.myntra.com/partners/affiliate
2. Register for affiliate program
3. Get credentials:
   - Partner ID
   - API Key
   - Secret Key
4. Implement OAuth2 flow if required
```

#### Step 2: Myntra Implementation
```python
# myntra_service.py
import hmac
import hashlib
import json
from datetime import datetime

class MyntraService:
    def __init__(self, partner_id: str, api_key: str, secret_key: str):
        self.partner_id = partner_id
        self.api_key = api_key
        self.secret_key = secret_key
        self.base_url = "https://api.myntra.com/v1"
    
    def _generate_signature(self, timestamp: str, request_id: str) -> str:
        """Generate HMAC signature for API request"""
        data = f"{self.partner_id}:{timestamp}:{request_id}"
        signature = hmac.new(
            self.secret_key.encode(),
            data.encode(),
            hashlib.sha256
        ).hexdigest()
        return signature
    
    async def search_products(
        self,
        query: str,
        filters: Dict = None
    ) -> List[Dict]:
        """Search products with advanced filters"""
        
        timestamp = datetime.utcnow().isoformat()
        request_id = str(uuid4())
        signature = self._generate_signature(timestamp, request_id)
        
        headers = {
            "X-Partner-ID": self.partner_id,
            "X-API-Key": self.api_key,
            "X-Timestamp": timestamp,
            "X-Request-ID": request_id,
            "X-Signature": signature,
            "Content-Type": "application/json"
        }
        
        payload = {
            "search": query,
            "filters": filters or {},
            "pagination": {"page": 1, "size": 20}
        }
        
        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{self.base_url}/search",
                json=payload,
                headers=headers
            )
            
            products = response.json()["results"]
            
            return [
                {
                    "product_id": p["id"],
                    "name": p["title"],
                    "price": p["price"],
                    "original_price": p.get("originalPrice"),
                    "discount": p.get("discount"),
                    "image_url": p["image"],
                    "platform": "myntra",
                    "affiliate_link": self._generate_affiliate_link(p["id"]),
                    "rating": p.get("rating", 0),
                    "reviews": p.get("reviewCount", 0),
                    "in_stock": p.get("availability") != "out_of_stock"
                }
                for p in products
            ]
    
    def _generate_affiliate_link(self, product_id: str) -> str:
        """Generate Myntra affiliate link"""
        return (
            f"https://www.myntra.com/shop/{product_id}"
            f"?utm_source=affiliate"
            f"&utm_medium=referral"
            f"&utm_campaign={self.partner_id}"
        )
```

---

## 3. Ajio Integration

### Web Scraping Approach (Fallback)

```python
# ajio_service.py
from bs4 import BeautifulSoup
import asyncio

class AjioService:
    """Scrape Ajio products (use as fallback)"""
    
    BASE_URL = "https://www.ajio.com"
    
    async def search_products(self, query: str, limit: int = 20) -> List[Dict]:
        """
        Scrape products from Ajio
        Note: Use sparingly, always respect robots.txt
        """
        
        async with httpx.AsyncClient() as client:
            # Simulate browser request
            headers = {
                "User-Agent": (
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/91.0.4472.124 Safari/537.36"
                )
            }
            
            search_url = f"{self.BASE_URL}/search?text={query}"
            response = await client.get(search_url, headers=headers)
            
            soup = BeautifulSoup(response.text, "html.parser")
            products = []
            
            # Parse product cards
            for item in soup.find_all("article", class_="productCardImg", limit=limit):
                try:
                    product_id = item.get("data-sku")
                    name = item.find("h2", class_="productCardName").text.strip()
                    price = item.find("span", class_="productCardPrice").text.strip()
                    image = item.find("img")["src"]
                    
                    products.append({
                        "product_id": product_id,
                        "name": name,
                        "price": int(price.replace("₹", "").replace(",", "")),
                        "image_url": image,
                        "platform": "ajio",
                        "affiliate_link": f"{self.BASE_URL}/p/{product_id}",
                        "in_stock": True  # Ajio doesn't show OOS in list
                    })
                except Exception as e:
                    logger.warning(f"Error parsing product: {e}")
                    continue
            
            return products
```

**Important**: Always check `robots.txt` and respect rate limits!

---

## 4. Integration Service

### Recommendation Engine with External APIs

```python
# recommendation_service.py
from typing import List, Dict
import asyncio

class RecommendationService:
    def __init__(
        self,
        flipkart_service: FlipkartService,
        myntra_service: MyntraService,
        ajio_service: AjioService
    ):
        self.flipkart = flipkart_service
        self.myntra = myntra_service
        self.ajio = ajio_service
        self.cache = Redis()
    
    async def get_recommendations(
        self,
        try_on_image_url: str,
        job_id: str,
        limit: int = 10
    ) -> List[Dict]:
        """
        Get product recommendations from all platforms
        """
        
        # Step 1: Generate CLIP embedding
        embedding = await self._generate_embedding(try_on_image_url)
        
        # Step 2: Search similar catalog items
        similar_items = await self._search_similar_items(embedding)
        
        # Step 3: Get keywords from try-on
        keywords = await self._extract_keywords(try_on_image_url)
        
        # Step 4: Search all platforms in parallel
        flipkart_results = asyncio.create_task(
            self.flipkart.search_products(" ".join(keywords))
        )
        myntra_results = asyncio.create_task(
            self.myntra.search_products(" ".join(keywords))
        )
        ajio_results = asyncio.create_task(
            self.ajio.search_products(" ".join(keywords))
        )
        
        # Step 5: Gather results
        results = await asyncio.gather(
            flipkart_results,
            myntra_results,
            ajio_results,
            return_exceptions=True
        )
        
        all_products = []
        for result in results:
            if isinstance(result, list):
                all_products.extend(result)
        
        # Step 6: Score and rank
        scored_products = await self._score_products(
            all_products,
            embedding,
            keywords
        )
        
        # Step 7: Dedup and sort
        unique_products = self._deduplicate(scored_products)
        ranked = sorted(
            unique_products,
            key=lambda x: x["combined_score"],
            reverse=True
        )[:limit]
        
        # Step 8: Cache results
        await self.cache.setex(
            f"recommendations:{job_id}",
            3600,  # 1 hour TTL
            json.dumps(ranked)
        )
        
        return ranked
    
    async def _score_products(
        self,
        products: List[Dict],
        embedding,
        keywords: List[str]
    ) -> List[Dict]:
        """
        Score products by relevance
        """
        
        for product in products:
            # Similarity score (0-1)
            similarity = await self._similarity_score(embedding, product)
            
            # Keyword match score (0-1)
            keyword_score = self._keyword_match_score(
                product["name"],
                keywords
            )
            
            # Platform commission bonus
            commission_bonus = {
                "flipkart": 0.05,
                "myntra": 0.03,
                "ajio": 0.02
            }.get(product["platform"], 0)
            
            # Rating bonus (0-0.1)
            rating_bonus = (product.get("rating", 0) / 5) * 0.1
            
            # Combined score
            product["combined_score"] = (
                similarity * 0.5 +
                keyword_score * 0.3 +
                commission_bonus +
                rating_bonus
            )
            
            product["score_breakdown"] = {
                "similarity": similarity,
                "keyword_match": keyword_score,
                "commission_bonus": commission_bonus,
                "rating_bonus": rating_bonus
            }
        
        return products
    
    def _deduplicate(self, products: List[Dict]) -> List[Dict]:
        """
        Remove duplicate products across platforms
        Keep the one with highest score
        """
        
        seen = {}
        deduped = []
        
        for product in products:
            # Create key from normalized name
            key = product["name"].lower().strip()
            
            if key in seen:
                # Keep the higher scoring one
                if product["combined_score"] > seen[key]["combined_score"]:
                    # Replace
                    deduped = [p for p in deduped if p["name"].lower() != key]
                    deduped.append(product)
                    seen[key] = product
            else:
                deduped.append(product)
                seen[key] = product
        
        return deduped
    
    def _keyword_match_score(self, product_name: str, keywords: List[str]) -> float:
        """Score based on keyword presence"""
        matches = sum(1 for kw in keywords if kw.lower() in product_name.lower())
        return min(matches / max(len(keywords), 1), 1.0)
```

---

## 5. Commission Tracking

### Track Sales & Commissions

```python
# commission_service.py

class CommissionService:
    def __init__(self, db):
        self.db = db
    
    async def track_click(
        self,
        job_id: str,
        product_id: str,
        platform: str,
        user_id: str
    ):
        """Track when user clicks on product"""
        
        click_record = {
            "id": str(uuid4()),
            "job_id": job_id,
            "product_id": product_id,
            "platform": platform,
            "user_id": user_id,
            "clicked_at": datetime.utcnow(),
            "status": "clicked",
            "commission": None
        }
        
        await self.db.clicks.insert_one(click_record)
    
    async def track_purchase(
        self,
        click_id: str,
        order_id: str,
        amount: float
    ):
        """Track purchase and calculate commission"""
        
        click_record = await self.db.clicks.find_one({"id": click_id})
        
        if not click_record:
            raise ValueError("Click record not found")
        
        # Check if within 30-day attribution window
        days_since_click = (datetime.utcnow() - click_record["clicked_at"]).days
        
        if days_since_click > 30:
            logger.warning(f"Click outside 30-day window: {click_id}")
            return
        
        # Calculate commission
        platform = click_record["platform"]
        commission_rate = {
            "flipkart": 0.05,    # 5%
            "myntra": 0.03,      # 3%
            "ajio": 0.02         # 2%
        }.get(platform, 0.02)
        
        commission = amount * commission_rate
        
        # Update click record
        await self.db.clicks.update_one(
            {"id": click_id},
            {
                "$set": {
                    "status": "purchased",
                    "order_id": order_id,
                    "purchase_amount": amount,
                    "commission": commission,
                    "purchased_at": datetime.utcnow()
                }
            }
        )
        
        # Create commission record
        commission_record = {
            "id": str(uuid4()),
            "click_id": click_id,
            "user_id": click_record["user_id"],
            "platform": platform,
            "order_id": order_id,
            "amount": amount,
            "commission": commission,
            "status": "pending",  # pending, paid, cancelled
            "created_at": datetime.utcnow()
        }
        
        await self.db.commissions.insert_one(commission_record)
    
    async def get_user_commissions(self, user_id: str) -> Dict:
        """Get commission summary for user"""
        
        commissions = await self.db.commissions.find({
            "user_id": user_id,
            "status": {"$in": ["pending", "paid"]}
        }).to_list(None)
        
        total_pending = sum(
            c["commission"] for c in commissions if c["status"] == "pending"
        )
        total_paid = sum(
            c["commission"] for c in commissions if c["status"] == "paid"
        )
        
        by_platform = {}
        for c in commissions:
            platform = c["platform"]
            if platform not in by_platform:
                by_platform[platform] = {"pending": 0, "paid": 0}
            by_platform[platform][c["status"]] += c["commission"]
        
        return {
            "total_pending": total_pending,
            "total_paid": total_paid,
            "by_platform": by_platform,
            "details": commissions
        }
```

---

## 6. Retry & Fallback Strategy

```python
# resilient_search.py

class ResilientProductSearch:
    async def search_with_fallback(
        self,
        query: str,
        primary_service,
        fallback_services: List
    ) -> List[Dict]:
        """
        Try primary service, fallback if fails
        """
        
        # Try primary service
        try:
            results = await asyncio.wait_for(
                primary_service.search_products(query),
                timeout=5
            )
            if results:
                return results
        except Exception as e:
            logger.warning(f"Primary service failed: {e}")
        
        # Try fallback services
        for fallback in fallback_services:
            try:
                results = await asyncio.wait_for(
                    fallback.search_products(query),
                    timeout=5
                )
                if results:
                    logger.info(f"Using {fallback.__class__.__name__}")
                    return results
            except Exception as e:
                logger.warning(f"Fallback failed: {e}")
        
        # All failed, return empty
        logger.error("All product search services failed")
        return []
```

---

## 7. Daily Catalog Sync

```python
# catalog_sync.py

class CatalogSyncService:
    async def sync_all_catalogs(self):
        """
        Daily job to sync popular items from all platforms
        """
        
        # Categories to sync
        categories = [
            "shirt", "pants", "dress", "jacket",
            "shoes", "accessories"
        ]
        
        for category in categories:
            logger.info(f"Syncing {category}...")
            
            # Search trending items
            popular_keywords = await self._get_trending_keywords(category)
            
            for keyword in popular_keywords:
                products = await self._search_all_platforms(keyword)
                
                # Store in catalog
                for product in products:
                    await self.db.external_products.update_one(
                        {"product_id": product["product_id"], "platform": product["platform"]},
                        {"$set": product},
                        upsert=True
                    )
    
    async def _search_all_platforms(self, query: str) -> List[Dict]:
        """Parallel search across all platforms"""
        
        tasks = [
            self.flipkart.search_products(query, limit=5),
            self.myntra.search_products(query, limit=5),
            self.ajio.search_products(query, limit=5)
        ]
        
        results = await asyncio.gather(*tasks, return_exceptions=True)
        all_products = []
        
        for result in results:
            if isinstance(result, list):
                all_products.extend(result)
        
        return all_products
```

---

## Cost-Benefit Analysis

### Revenue per User
```
Average user:
- Clicks on 2 product recommendations per try-on
- 15% click-through leads to purchase
- Average purchase: ₹2,000
- Commission rate: 3% average
- Revenue per purchase: ₹60

Revenue per 1M users:
- Monthly try-ons: 1M × 50 = 50M
- Recommendations shown: 50M × 10 = 500M
- Clicks: 500M × 0.02 = 10M
- Purchases: 10M × 0.15 = 1.5M
- Revenue: 1.5M × ₹60 = ₹90M/month

Minus commission payout: -₹180K
Minus infrastructure: -₹450K
Net profit: ~₹89.4M/month
```

### API Rate Limits
```
Flipkart:
- 1000 requests/minute
- 10M requests/day limit

Myntra:
- 500 requests/minute
- Custom limits per tier

Ajio:
- No official API (scraping only)
- Keep requests to <100/minute
```

---

## Best Practices

1. **Cache heavily**: Cache search results for 1 hour
2. **Batch requests**: Combine similar searches
3. **Monitor latency**: Track response times
4. **Handle failures gracefully**: Fallback to static catalog
5. **Respect rate limits**: Use token buckets
6. **Track attribution**: Monitor conversions
7. **Optimize for CTR**: Show best products first
8. **A/B test**: Test different ranking algorithms

---

## References

- [Flipkart Affiliate API](https://docs.flipkart.com/api/)
- [Myntra Partner Program](https://www.myntra.com/partners/affiliate)
- [Ajio Affiliate Program](https://www.ajio.com/partners/affiliate)
- [Commission Tracking Best Practices](https://partnercentral.amazon.com/)

---

See [API_DOCS.md](../backend/API_DOCS.md) for recommendation endpoint details.
