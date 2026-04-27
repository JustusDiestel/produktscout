import type { Product, ProductGroup, ProductStatus } from "@/types/product";
import * as ImagePicker from "expo-image-picker";
import * as SQLite from "expo-sqlite";
import { useEffect, useMemo, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

const statusLabels: Record<ProductStatus, string> = {
  NEW: "Neu",
  REVIEW: "Prüfen",
  SELL: "Verkaufen",
  DO_NOT_SELL: "Nicht verkaufen",
  WATCH: "Beobachten",
};

const defaultLabels = [
  "Hohe Marge",
  "Marge zu niedrig",
  "Konkurrenz zu hoch",
  "Guter Lieferant",
  "MOQ zu hoch",
  "Versand zu teuer",
  "Rechtliches Risiko",
  "Beobachten",
];

const db = SQLite.openDatabaseSync("produktscout.db");

function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function createInviteCode() {
  return `LOCAL-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export default function HomeScreen() {
  const [products, setProducts] = useState<Product[]>([]);
  const [currentGroup, setCurrentGroup] = useState<ProductGroup | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<ProductStatus>("NEW");

  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "",
    sourceUrl: "",
    imageUris: [] as string[],
    sellPrice: "",
    buyPrice: "",
    currency: "EUR",
  });

  useEffect(() => {
    db.execSync(`
      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY NOT NULL,
        groupId TEXT,
        title TEXT NOT NULL,
        description TEXT,
        category TEXT,
        sourceUrl TEXT,
        imageUris TEXT NOT NULL DEFAULT '[]',
        sellPrice REAL,
        buyPrice REAL,
        currency TEXT NOT NULL,
        status TEXT NOT NULL,
        labels TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );
    `);

    db.execSync(`
      CREATE TABLE IF NOT EXISTS groups (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        defaultCurrency TEXT NOT NULL,
        inviteCode TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );
    `);

    try {
      db.execSync(
        `ALTER TABLE products ADD COLUMN imageUris TEXT NOT NULL DEFAULT '[]';`
      );
    } catch (error) {
      // Spalte existiert wahrscheinlich schon.
    }

    try {
      db.execSync(`ALTER TABLE products ADD COLUMN groupId TEXT;`);
    } catch (error) {
      // Spalte existiert wahrscheinlich schon.
    }

    ensureDefaultGroup();
  }, []);

  const stats = useMemo(() => {
    return {
      total: products.length,
      sell: products.filter((product) => product.status === "SELL").length,
      doNotSell: products.filter(
        (product) => product.status === "DO_NOT_SELL"
      ).length,
      watch: products.filter((product) => product.status === "WATCH").length,
    };
  }, [products]);

  function ensureDefaultGroup() {
    const existingGroups = db.getAllSync(
      "SELECT * FROM groups ORDER BY createdAt ASC LIMIT 1"
    ) as any[];

    let group: ProductGroup;

    if (existingGroups.length > 0) {
      const row = existingGroups[0];

      group = {
        id: row.id,
        name: row.name,
        defaultCurrency: row.defaultCurrency,
        inviteCode: row.inviteCode,
        createdAt: row.createdAt,
      };
    } else {
      group = {
        id: createId(),
        name: "Meine Produktgruppe",
        defaultCurrency: "EUR",
        inviteCode: createInviteCode(),
        createdAt: new Date().toISOString(),
      };

      db.runSync(
        `
          INSERT INTO groups (
            id,
            name,
            defaultCurrency,
            inviteCode,
            createdAt
          ) VALUES (?, ?, ?, ?, ?);
        `,
        [
          group.id,
          group.name,
          group.defaultCurrency,
          group.inviteCode,
          group.createdAt,
        ]
      );
    }

    db.runSync("UPDATE products SET groupId = ? WHERE groupId IS NULL;", [
      group.id,
    ]);

    setCurrentGroup(group);
    setForm((current) => ({
      ...current,
      currency: group.defaultCurrency,
    }));
    loadProductsFromDatabase(group.id);
  }

  function loadProductsFromDatabase(groupId?: string) {
    const activeGroupId = groupId ?? currentGroup?.id;

    if (!activeGroupId) return;

    const rows = db.getAllSync(
      "SELECT * FROM products WHERE groupId = ? ORDER BY createdAt DESC",
      [activeGroupId]
    );

    const loadedProducts: Product[] = rows.map((row: any) => ({
      id: row.id,
      groupId: row.groupId,
      title: row.title,
      description: row.description ?? undefined,
      category: row.category ?? undefined,
      sourceUrl: row.sourceUrl ?? undefined,
      imageUris: JSON.parse(row.imageUris || "[]"),
      sellPrice: typeof row.sellPrice === "number" ? row.sellPrice : undefined,
      buyPrice: typeof row.buyPrice === "number" ? row.buyPrice : undefined,
      currency: row.currency,
      status: row.status as ProductStatus,
      labels: JSON.parse(row.labels || "[]"),
      createdAt: row.createdAt,
    }));

    setProducts(loadedProducts);
  }

  async function pickImages() {
    if (form.imageUris.length >= 4) {
      alert("Du kannst maximal 4 Bilder pro Produkt hinzufügen.");
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      alert("Zugriff auf Fotos wurde verweigert.");
      return;
    }

    const remainingSlots = 4 - form.imageUris.length;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      selectionLimit: remainingSlots,
      quality: 0.8,
    });

    if (result.canceled) return;

    const selectedUris = result.assets.map((asset) => asset.uri).filter(Boolean);

    setForm((current) => ({
      ...current,
      imageUris: [...current.imageUris, ...selectedUris].slice(0, 4),
    }));
  }

  function removeFormImage(imageUri: string) {
    setForm((current) => ({
      ...current,
      imageUris: current.imageUris.filter((uri) => uri !== imageUri),
    }));
  }

  function addProduct() {
    if (!form.title.trim()) return;
    if (!currentGroup) return;

    const product: Product = {
      id: createId(),
      groupId: currentGroup.id,
      title: form.title.trim(),
      description: form.description.trim() || undefined,
      category: form.category.trim() || undefined,
      sourceUrl: form.sourceUrl.trim() || undefined,
      imageUris: form.imageUris,
      sellPrice: form.sellPrice ? Number(form.sellPrice) : undefined,
      buyPrice: form.buyPrice ? Number(form.buyPrice) : undefined,
      currency: form.currency.trim() || currentGroup.defaultCurrency,
      status: selectedStatus,
      labels: [],
      createdAt: new Date().toISOString(),
    };

    db.runSync(
      `
        INSERT INTO products (
          id,
          groupId,
          title,
          description,
          category,
          sourceUrl,
          imageUris,
          sellPrice,
          buyPrice,
          currency,
          status,
          labels,
          createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
      `,
      [
        product.id,
        product.groupId,
        product.title,
        product.description ?? null,
        product.category ?? null,
        product.sourceUrl ?? null,
        JSON.stringify(product.imageUris),
        product.sellPrice ?? null,
        product.buyPrice ?? null,
        product.currency,
        product.status,
        JSON.stringify(product.labels),
        product.createdAt,
      ]
    );

    setProducts((current) => [product, ...current]);

    setForm({
      title: "",
      description: "",
      category: "",
      sourceUrl: "",
      imageUris: [],
      sellPrice: "",
      buyPrice: "",
      currency: currentGroup.defaultCurrency,
    });

    setSelectedStatus("NEW");
  }

  function updateStatus(productId: string, status: ProductStatus) {
    db.runSync("UPDATE products SET status = ? WHERE id = ?;", [
      status,
      productId,
    ]);

    setProducts((current) =>
      current.map((product) =>
        product.id === productId ? { ...product, status } : product
      )
    );
  }

  function toggleLabel(productId: string, label: string) {
    setProducts((current) =>
      current.map((product) => {
        if (product.id !== productId) return product;

        const hasLabel = product.labels.includes(label);

        const updatedProduct = {
          ...product,
          labels: hasLabel
            ? product.labels.filter((item) => item !== label)
            : [...product.labels, label],
        };

        db.runSync("UPDATE products SET labels = ? WHERE id = ?;", [
          JSON.stringify(updatedProduct.labels),
          productId,
        ]);

        return updatedProduct;
      })
    );
  }

  function deleteProduct(productId: string) {
    db.runSync("DELETE FROM products WHERE id = ?;", [productId]);

    setProducts((current) =>
      current.filter((product) => product.id !== productId)
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Text style={styles.title}>ProduktScout</Text>
      <Text style={styles.subtitle}>
        Produktideen sammeln, bewerten und für die Akquise strukturieren.
      </Text>

      {currentGroup ? (
        <View style={styles.groupCard}>
          <Text style={styles.groupName}>{currentGroup.name}</Text>
          <Text style={styles.groupMeta}>
            Standardwährung: {currentGroup.defaultCurrency} · Code:{" "}
            {currentGroup.inviteCode}
          </Text>
        </View>
      ) : null}

      <View style={styles.statsGrid}>
        <StatCard label="Alle" value={stats.total} />
        <StatCard label="Verkaufen" value={stats.sell} />
        <StatCard label="Nicht" value={stats.doNotSell} />
        <StatCard label="Watch" value={stats.watch} />
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Produkt hinzufügen</Text>

        <TextInput
          style={styles.input}
          placeholder="Produktname"
          placeholderTextColor="#64748b"
          value={form.title}
          onChangeText={(title) => setForm({ ...form, title })}
        />

        <TextInput
          style={styles.input}
          placeholder="Kategorie"
          placeholderTextColor="#64748b"
          value={form.category}
          onChangeText={(category) => setForm({ ...form, category })}
        />

        <TextInput
          style={styles.input}
          placeholder="Beschreibung"
          placeholderTextColor="#64748b"
          value={form.description}
          onChangeText={(description) => setForm({ ...form, description })}
        />

        <TextInput
          style={styles.input}
          placeholder="Quelle / Link"
          placeholderTextColor="#64748b"
          value={form.sourceUrl}
          onChangeText={(sourceUrl) => setForm({ ...form, sourceUrl })}
          autoCapitalize="none"
        />

        <Pressable style={styles.imagePickerButton} onPress={pickImages}>
          <Text style={styles.imagePickerButtonText}>
            {form.imageUris.length > 0
              ? `Bilder hinzufügen (${form.imageUris.length}/4)`
              : "Bilder auswählen"}
          </Text>
        </Pressable>

        {form.imageUris.length > 0 ? (
          <View style={styles.imageGrid}>
            {form.imageUris.map((imageUri) => (
              <View key={imageUri} style={styles.imageGridItem}>
                <Image source={{ uri: imageUri }} style={styles.gridImage} />
                <Pressable
                  style={styles.removeImageButton}
                  onPress={() => removeFormImage(imageUri)}
                >
                  <Text style={styles.removeImageButtonText}>×</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.row}>
          <TextInput
            style={[styles.input, styles.flex]}
            placeholder="VK"
            placeholderTextColor="#64748b"
            value={form.sellPrice}
            onChangeText={(sellPrice) => setForm({ ...form, sellPrice })}
            keyboardType="decimal-pad"
          />

          <TextInput
            style={[styles.input, styles.flex]}
            placeholder="EK"
            placeholderTextColor="#64748b"
            value={form.buyPrice}
            onChangeText={(buyPrice) => setForm({ ...form, buyPrice })}
            keyboardType="decimal-pad"
          />

          <TextInput
            style={[styles.input, styles.currencyInput]}
            placeholder="EUR"
            placeholderTextColor="#64748b"
            value={form.currency}
            onChangeText={(currency) =>
              setForm({ ...form, currency: currency.toUpperCase() })
            }
            autoCapitalize="characters"
          />
        </View>

        <Text style={styles.smallLabel}>Initialer Status</Text>
        <View style={styles.pillWrap}>
          {(Object.keys(statusLabels) as ProductStatus[]).map((status) => (
            <Pressable
              key={status}
              style={[
                styles.pill,
                selectedStatus === status && styles.pillActive,
              ]}
              onPress={() => setSelectedStatus(status)}
            >
              <Text
                style={[
                  styles.pillText,
                  selectedStatus === status && styles.pillTextActive,
                ]}
              >
                {statusLabels[status]}
              </Text>
            </Pressable>
          ))}
        </View>

        <Pressable style={styles.primaryButton} onPress={addProduct}>
          <Text style={styles.primaryButtonText}>Produkt speichern</Text>
        </Pressable>
      </View>

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitle}>Produkte</Text>
        <Text style={styles.muted}>{products.length} Einträge</Text>
      </View>

      {products.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            Noch keine Produkte. Lege dein erstes Produkt oben an.
          </Text>
        </View>
      ) : (
        products.map((product) => (
          <View key={product.id} style={styles.productCard}>
            {product.imageUris.length > 0 ? (
              <View style={styles.imageGrid}>
                {product.imageUris.map((imageUri) => (
                  <Image
                    key={imageUri}
                    source={{ uri: imageUri }}
                    style={styles.gridImage}
                  />
                ))}
              </View>
            ) : null}

            <View style={styles.productHeader}>
              <View style={styles.flex}>
                <Text style={styles.productTitle}>{product.title}</Text>
                <Text style={styles.muted}>
                  {product.category || "Keine Kategorie"} ·{" "}
                  {statusLabels[product.status]}
                </Text>
              </View>

              <Pressable onPress={() => deleteProduct(product.id)}>
                <Text style={styles.deleteText}>Löschen</Text>
              </Pressable>
            </View>

            {product.description ? (
              <Text style={styles.description}>{product.description}</Text>
            ) : null}

            <View style={styles.priceRow}>
              <Text style={styles.priceText}>
                VK:{" "}
                {typeof product.sellPrice === "number"
                  ? `${product.sellPrice.toFixed(2)} ${product.currency}`
                  : "-"}
              </Text>
              <Text style={styles.priceText}>
                EK:{" "}
                {typeof product.buyPrice === "number"
                  ? `${product.buyPrice.toFixed(2)} ${product.currency}`
                  : "-"}
              </Text>
            </View>

            <Text style={styles.smallLabel}>Status ändern</Text>
            <View style={styles.pillWrap}>
              {(Object.keys(statusLabels) as ProductStatus[]).map((status) => (
                <Pressable
                  key={status}
                  style={[
                    styles.pill,
                    product.status === status && styles.pillActive,
                  ]}
                  onPress={() => updateStatus(product.id, status)}
                >
                  <Text
                    style={[
                      styles.pillText,
                      product.status === status && styles.pillTextActive,
                    ]}
                  >
                    {statusLabels[status]}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.smallLabel}>Labels</Text>
            <View style={styles.pillWrap}>
              {defaultLabels.map((label) => {
                const active = product.labels.includes(label);

                return (
                  <Pressable
                    key={label}
                    style={[styles.labelPill, active && styles.labelPillActive]}
                    onPress={() => toggleLabel(product.id, label)}
                  >
                    <Text
                      style={[
                        styles.labelPillText,
                        active && styles.labelPillTextActive,
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#0f172a",
  },
  container: {
    padding: 20,
    paddingTop: 72,
    paddingBottom: 48,
  },
  title: {
    color: "white",
    fontSize: 34,
    fontWeight: "800",
  },
  subtitle: {
    color: "#cbd5e1",
    fontSize: 16,
    lineHeight: 24,
    marginTop: 8,
    marginBottom: 24,
  },
  groupCard: {
    backgroundColor: "#1e293b",
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
  },
  groupName: {
    color: "white",
    fontSize: 18,
    fontWeight: "800",
  },
  groupMeta: {
    color: "#94a3b8",
    fontSize: 13,
    marginTop: 4,
  },
  statsGrid: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    backgroundColor: "#1e293b",
    borderRadius: 18,
    padding: 14,
  },
  statLabel: {
    color: "#94a3b8",
    fontSize: 12,
  },
  statValue: {
    color: "white",
    fontSize: 24,
    fontWeight: "800",
    marginTop: 4,
  },
  card: {
    backgroundColor: "#1e293b",
    borderRadius: 22,
    padding: 18,
    marginBottom: 26,
  },
  sectionTitle: {
    color: "white",
    fontSize: 21,
    fontWeight: "800",
    marginBottom: 14,
  },
  input: {
    backgroundColor: "#0f172a",
    color: "white",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 16,
    marginBottom: 10,
  },
  row: {
    flexDirection: "row",
    gap: 10,
  },
  flex: {
    flex: 1,
  },
  currencyInput: {
    width: 84,
  },
  smallLabel: {
    color: "#94a3b8",
    fontSize: 13,
    fontWeight: "700",
    marginTop: 10,
    marginBottom: 8,
  },
  pillWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  pill: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: "#334155",
  },
  pillActive: {
    backgroundColor: "white",
  },
  pillText: {
    color: "#cbd5e1",
    fontSize: 13,
    fontWeight: "700",
  },
  pillTextActive: {
    color: "#0f172a",
  },
  primaryButton: {
    marginTop: 18,
    backgroundColor: "white",
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#0f172a",
    fontSize: 16,
    fontWeight: "800",
  },
  imagePickerButton: {
    backgroundColor: "#334155",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    marginBottom: 10,
  },
  imagePickerButtonText: {
    color: "white",
    fontSize: 15,
    fontWeight: "800",
  },
  imageGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 12,
  },
  imageGridItem: {
    width: "48%",
    position: "relative",
  },
  gridImage: {
    width: "48%",
    height: 150,
    borderRadius: 16,
    backgroundColor: "#0f172a",
  },
  removeImageButton: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(15, 23, 42, 0.85)",
    alignItems: "center",
    justifyContent: "center",
  },
  removeImageButtonText: {
    color: "white",
    fontSize: 20,
    fontWeight: "800",
    lineHeight: 22,
  },
  listHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  muted: {
    color: "#94a3b8",
    fontSize: 13,
  },
  emptyCard: {
    backgroundColor: "#1e293b",
    borderRadius: 20,
    padding: 20,
  },
  emptyText: {
    color: "#cbd5e1",
    fontSize: 15,
  },
  productCard: {
    backgroundColor: "#1e293b",
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
  },
  productHeader: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
  },
  productTitle: {
    color: "white",
    fontSize: 19,
    fontWeight: "800",
    marginBottom: 4,
  },
  deleteText: {
    color: "#fca5a5",
    fontSize: 13,
    fontWeight: "700",
  },
  description: {
    color: "#cbd5e1",
    lineHeight: 21,
    marginTop: 12,
  },
  priceRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 14,
  },
  priceText: {
    color: "white",
    fontSize: 15,
    fontWeight: "700",
  },
  labelPill: {
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 8,
    backgroundColor: "#0f172a",
    borderWidth: 1,
    borderColor: "#334155",
  },
  labelPillActive: {
    backgroundColor: "#e0f2fe",
    borderColor: "#e0f2fe",
  },
  labelPillText: {
    color: "#cbd5e1",
    fontSize: 13,
    fontWeight: "700",
  },
  labelPillTextActive: {
    color: "#0f172a",
  },
});