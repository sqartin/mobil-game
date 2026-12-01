package com.lodos.korfezi;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.AcknowledgePurchaseResponseListener;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.ConsumeResponseListener;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.ProductDetailsResponseListener;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesResponseListener;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryProductDetailsResult;
import com.android.billingclient.api.QueryPurchasesParams;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Google Play Billing (one-time products) for the web game, exposed to the page as {@code window.LodosBilling}.
 *
 * JS → Java (all asynchronous, results come back as events):
 *   connect(), queryProducts(jsonArrayOfIds), purchase(productId), restore(), acknowledge(token), consume(token)
 * Java → JS: {@code window.dispatchEvent(new CustomEvent('lodos:billing', {detail: '<json>'}))} with {@code type}:
 *   ready {ok, code, message} · disconnected · products {items:[{id,title,description,price,micros,currency}], missing:[]}
 *   purchases {source:'update'|'query', items:[{token, products, state, acknowledged, orderId, quantity, verified}]}
 *   purchaseError {productId, code, message}   (USER_CANCELED = 1, ITEM_ALREADY_OWNED = 7 → page runs restore())
 *   acknowledged / consumed {token, ok, code} · restored {ok, code}
 * Entitlements and the "granted once per purchase token" ledger live in the page (src/store/store.js); this class only
 * talks to Play. Signature check: when the build injected the Play Console licence key (res string play_license_key),
 * each purchase's signature is verified locally and reported as {@code verified}; without a key it is reported as null.
 * There is no server: client-side verification is the best this app can do (see store/PLAY_STORE.md).
 */
final class BillingBridge implements PurchasesUpdatedListener {
    private static final String TAG = "LodosBilling";
    private static final long RETRY_MIN_MS = 1000, RETRY_MAX_MS = 60000;

    private final Activity activity;
    private WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<String, ProductDetails> details = new HashMap<String, ProductDetails>();
    private final PublicKey licenseKey;
    private BillingClient client;
    private boolean connecting;
    private long retryMs = RETRY_MIN_MS;
    private boolean destroyed;

    BillingBridge(Activity activity, String base64LicenseKey) {
        this.activity = activity;
        this.licenseKey = parseKey(base64LicenseKey);
    }

    /** The page host; replaced when the renderer is rebuilt after a crash. */
    void setWebView(WebView w) { web = w; }

    // ------------------------------------------------------------------ connection
    private void ensureClient() {
        if (client != null) return;
        client = BillingClient.newBuilder(activity)
                .setListener(this)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .enableAutoServiceReconnection()
                .build();
    }

    private void startConnection() {
        if (destroyed) return;
        ensureClient();
        if (client.isReady()) { emit(event("ready").put2("ok", true).put2("code", 0)); return; }
        if (connecting) return;
        connecting = true;
        client.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult r) {
                connecting = false;
                boolean ok = r.getResponseCode() == BillingClient.BillingResponseCode.OK;
                if (ok) retryMs = RETRY_MIN_MS;
                emit(event("ready").put2("ok", ok).put2("code", r.getResponseCode()).put2("message", r.getDebugMessage()));
                // BILLING_UNAVAILABLE (no Play Store / unsupported account) is final; transient errors are retried
                if (!ok && r.getResponseCode() != BillingClient.BillingResponseCode.BILLING_UNAVAILABLE) scheduleRetry();
            }

            @Override
            public void onBillingServiceDisconnected() {
                connecting = false;
                emit(event("disconnected"));
                scheduleRetry();
            }
        });
    }

    private void scheduleRetry() {
        if (destroyed) return;
        final long wait = retryMs;
        retryMs = Math.min(RETRY_MAX_MS, retryMs * 2);
        main.postDelayed(new Runnable() {
            @Override
            public void run() { startConnection(); }
        }, wait);
    }

    /** Runs {@code r} once the client is connected; reports {@code failType} to the page when it cannot connect. */
    private void whenReady(final Runnable r, final String failType, final String productId) {
        main.post(new Runnable() {
            @Override
            public void run() {
                if (destroyed) return;
                ensureClient();
                if (client.isReady()) { r.run(); return; }
                startConnection();
                emit(event(failType).put2("productId", productId).put2("code", BillingClient.BillingResponseCode.SERVICE_DISCONNECTED)
                        .put2("message", "billing not connected"));
            }
        });
    }

    void destroy() {
        destroyed = true;
        main.removeCallbacksAndMessages(null);
        if (client != null) { try { client.endConnection(); } catch (RuntimeException e) { /* already closed */ } client = null; }
    }

    // ------------------------------------------------------------------ JS API
    @JavascriptInterface
    public void connect() {
        main.post(new Runnable() {
            @Override
            public void run() { startConnection(); }
        });
    }

    @JavascriptInterface
    public void queryProducts(String idsJson) {
        final List<QueryProductDetailsParams.Product> list = new ArrayList<QueryProductDetailsParams.Product>();
        try {
            JSONArray ids = new JSONArray(idsJson);
            for (int i = 0; i < ids.length(); i++) {
                list.add(QueryProductDetailsParams.Product.newBuilder().setProductId(ids.getString(i))
                        .setProductType(BillingClient.ProductType.INAPP).build());
            }
        } catch (JSONException e) {
            emit(event("products").put2("ok", false).put2("message", "bad id list"));
            return;
        }
        if (list.isEmpty()) return;
        whenReady(new Runnable() {
            @Override
            public void run() {
                client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(list).build(),
                        new ProductDetailsResponseListener() {
                            @Override
                            public void onProductDetailsResponse(final BillingResult r, final QueryProductDetailsResult res) {
                                main.post(new Runnable() {
                                    @Override
                                    public void run() { onProducts(r, res); }
                                });
                            }
                        });
            }
        }, "products", null);
    }

    private void onProducts(BillingResult r, QueryProductDetailsResult res) {
        Ev e = event("products").put2("ok", r.getResponseCode() == BillingClient.BillingResponseCode.OK).put2("code", r.getResponseCode());
        JSONArray items = new JSONArray();
        JSONArray missing = new JSONArray();
        if (res != null) {
            for (ProductDetails d : res.getProductDetailsList()) {
                details.put(d.getProductId(), d);
                ProductDetails.OneTimePurchaseOfferDetails o = d.getOneTimePurchaseOfferDetails();
                Ev it = new Ev().put2("id", d.getProductId()).put2("title", d.getName()).put2("description", d.getDescription());
                if (o != null) it.put2("price", o.getFormattedPrice()).put2("micros", o.getPriceAmountMicros()).put2("currency", o.getPriceCurrencyCode());
                items.put(it);
            }
            for (int i = 0; i < res.getUnfetchedProductList().size(); i++) missing.put(res.getUnfetchedProductList().get(i).getProductId());
        }
        emit(e.put2("items", items).put2("missing", missing));
    }

    @JavascriptInterface
    public void purchase(final String productId) {
        whenReady(new Runnable() {
            @Override
            public void run() {
                ProductDetails d = details.get(productId);
                if (d == null) {
                    emit(event("purchaseError").put2("productId", productId).put2("code", BillingClient.BillingResponseCode.ITEM_UNAVAILABLE)
                            .put2("message", "product details not loaded"));
                    return;
                }
                List<BillingFlowParams.ProductDetailsParams> p = new ArrayList<BillingFlowParams.ProductDetailsParams>();
                p.add(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(d).build());
                BillingResult r = client.launchBillingFlow(activity, BillingFlowParams.newBuilder().setProductDetailsParamsList(p).build());
                if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    emit(event("purchaseError").put2("productId", productId).put2("code", r.getResponseCode()).put2("message", r.getDebugMessage()));
                }
            }
        }, "purchaseError", productId);
    }

    /** Owned / unconsumed one-time purchases (also those bought on another device or while the app was closed). */
    @JavascriptInterface
    public void restore() {
        whenReady(new Runnable() {
            @Override
            public void run() {
                client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                        new PurchasesResponseListener() {
                            @Override
                            public void onQueryPurchasesResponse(final BillingResult r, final List<Purchase> list) {
                                main.post(new Runnable() {
                                    @Override
                                    public void run() {
                                        boolean ok = r.getResponseCode() == BillingClient.BillingResponseCode.OK;
                                        if (ok) emitPurchases("query", list);
                                        emit(event("restored").put2("ok", ok).put2("code", r.getResponseCode()));
                                    }
                                });
                            }
                        });
            }
        }, "restored", null);
    }

    @JavascriptInterface
    public void acknowledge(final String token) {
        whenReady(new Runnable() {
            @Override
            public void run() {
                client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(token).build(),
                        new AcknowledgePurchaseResponseListener() {
                            @Override
                            public void onAcknowledgePurchaseResponse(BillingResult r) {
                                emit(event("acknowledged").put2("token", token).put2("ok", r.getResponseCode() == BillingClient.BillingResponseCode.OK)
                                        .put2("code", r.getResponseCode()));
                            }
                        });
            }
        }, "acknowledged", null);
    }

    @JavascriptInterface
    public void consume(final String token) {
        whenReady(new Runnable() {
            @Override
            public void run() {
                client.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(token).build(), new ConsumeResponseListener() {
                    @Override
                    public void onConsumeResponse(BillingResult r, String t) {
                        emit(event("consumed").put2("token", token).put2("ok", r.getResponseCode() == BillingClient.BillingResponseCode.OK)
                                .put2("code", r.getResponseCode()));
                    }
                });
            }
        }, "consumed", null);
    }

    // ------------------------------------------------------------------ purchase updates
    @Override
    public void onPurchasesUpdated(BillingResult r, List<Purchase> purchases) {
        int code = r.getResponseCode();
        if (code == BillingClient.BillingResponseCode.OK) {
            emitPurchases("update", purchases);
        } else {
            // USER_CANCELED, ITEM_ALREADY_OWNED (the page restores), network / service errors
            emit(event("purchaseError").put2("code", code).put2("message", r.getDebugMessage()));
        }
    }

    private void emitPurchases(String source, List<Purchase> list) {
        JSONArray items = new JSONArray();
        if (list != null) {
            for (Purchase p : list) {
                JSONArray ids = new JSONArray();
                for (String id : p.getProducts()) ids.put(id);
                String state = p.getPurchaseState() == Purchase.PurchaseState.PURCHASED ? "purchased"
                        : p.getPurchaseState() == Purchase.PurchaseState.PENDING ? "pending" : "unknown";
                Ev it = new Ev().put2("token", p.getPurchaseToken()).put2("products", ids).put2("state", state)
                        .put2("acknowledged", p.isAcknowledged()).put2("orderId", p.getOrderId()).put2("quantity", p.getQuantity());
                Boolean v = verify(p.getOriginalJson(), p.getSignature());
                it.put2("verified", v == null ? JSONObject.NULL : v);
                items.put(it);
            }
        }
        emit(event("purchases").put2("source", source).put2("items", items));
    }

    // ------------------------------------------------------------------ signature (optional, local)
    private static PublicKey parseKey(String b64) {
        if (b64 == null || b64.trim().length() == 0) return null;
        try {
            byte[] raw = Base64.decode(b64.trim(), Base64.DEFAULT);
            return KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(raw));
        } catch (Exception e) {
            Log.w(TAG, "invalid licence key", e);
            return null;
        }
    }

    /** true / false with a licence key, null without one. */
    private Boolean verify(String json, String sig) {
        if (licenseKey == null) return null;
        if (json == null || sig == null) return Boolean.FALSE;
        try {
            Signature s = Signature.getInstance("SHA1withRSA");
            s.initVerify(licenseKey);
            s.update(json.getBytes("UTF-8"));
            return s.verify(Base64.decode(sig, Base64.DEFAULT));
        } catch (Exception e) {
            return Boolean.FALSE;
        }
    }

    // ------------------------------------------------------------------ events to the page
    private static Ev event(String type) { return new Ev().put2("type", type); }

    private void emit(final JSONObject o) {
        final String js = "window.dispatchEvent(new CustomEvent('lodos:billing',{detail:" + JSONObject.quote(o.toString()) + "}));";
        main.post(new Runnable() {
            @Override
            public void run() {
                if (!destroyed && web != null) web.evaluateJavascript(js, null);
            }
        });
    }

    /** JSONObject with a chaining put that never throws (keys are constants, values plain). */
    private static final class Ev extends JSONObject {
        Ev put2(String k, Object v) {
            try { put(k, v == null ? JSONObject.NULL : v); } catch (JSONException e) { /* finite values only */ }
            return this;
        }
    }
}
