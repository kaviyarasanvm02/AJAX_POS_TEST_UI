import { getNetUnitPrice, getNetUnitPricebyRoundTotalPrice, getTaxAmount, getTaxAmountbyTotalPrice, getTotalPrice, getTaxAmountbyTotalGrossPrice } from "./calculations.util.js";
import { DEFAULT_TAX_CODE, DEFAULT_TAX_PERCENT, TOTAL_AMT_PRECISION } from "../../config/config.js";
import { getCustomerSpecialPrice } from "../../helper/customer.js";
import { getValidNumber, round } from "../../config/util.js";
import api from "../../config/api-nodejs";

const getBomChildren = async (fatherCode) => {
  try {
    const res = await api.get(`custom/bom/children/${fatherCode}`);
    return res.data;
  } catch (err) {
    console.error("Failed to fetch BOM children:", err);
    return [];
  }
};
/**
 * Checks if the `itemsList` contains a Batch or Serial Item
 * @param {*} itemsList 
 */
export const hasBatchSerialItems = (itemsList) => {
  // NOTE: 'InvntItem' will be "Y" for Batch & Serial Items
  const hasBatchSerial = itemsList.some(item => item.ManBtchNum === "Y" || item.ManSerNum === "Y"); //|| item.InvntItem === "Y"
  return hasBatchSerial;
}

/**
 * Adds the selectedItem to the cart in the Invoice or SQ screen
 * @param {*} selectedItem  Currently scanned or searched Item
 * @param {*} addedItems    Items from `context` that are already added to the Invoice or SQ
 * @param {*} taxProp       Tax Prop from `context`
 * @param {*} setItem       Setter method from the Invoice or SQ `context`
 * @param {*} updateItem    Update method from the `context`
 * @param {*} getLocationBasedDefaultCardCode   Method to get Location based CardCode from `UserPermissionsContext`
 */
export const handleItemScan = async (selectedItem, addedItems, setItem, updateItem, taxProp,
  customer, isOneTimeCustomer, isCODCustomer, getLocationBasedDefaultCardCode, isGrossPriceEnabled = false
) => {
  console.log("Scanned Item: ", JSON.stringify(selectedItem));

  if (selectedItem) {
    let { ItemCode, ItemName, Price, Discount, BinAbsEntry, InvntryUom, WhsCode,
      ManBtchNum, ManSerNum, ItmsGrpName, BinCode, PriceListName, PriceList, FCCCItem, SalesUOM, InvntItem, DiscApplied, TreeType
    } = selectedItem;

    try {
      const cardCode = !isOneTimeCustomer ? customer.CardCode
        : getLocationBasedDefaultCardCode(isCODCustomer);

      // Get Special Price
      if (cardCode) {
        let specialPrice = "";
        specialPrice = await getCustomerSpecialPrice(cardCode, ItemCode, WhsCode);
        if (specialPrice) {
          // Parse the response dates
          const fromDate = new Date(specialPrice.FromDate);
          const toDate = new Date(specialPrice.ToDate);
          const currentDate = new Date();
          // Check if the current date is within the valid range
          if (currentDate >= fromDate && currentDate <= toDate) {
            // If the current date is within the range, use the special price
            Price = getValidNumber(specialPrice.Price);
          }
          // else {
          //     // If the current date is not within the range, use the header price
          //     Price = getValidNumber(specialPrice.PriceHeader);
          // }
        }
      }
    }
    catch (err) {
      console.log("Unable to get Special Price. Setting the default Price!");
    }

    let matchingIndex = -1, matchingItem;
    if (addedItems && Array.isArray(addedItems) && addedItems.length > 0) {
      // Find the first existing item that matches the Code and Warehouse, AND is NOT a BOM item or child.
      matchingIndex = addedItems.findIndex(item => 
        item.ItemCode === ItemCode && 
        item.WhsCode === WhsCode && 
        item.TreeType !== 'S' && 
        item.TreeType !== 'T' && 
        !item.isBomChild
      );
      
      if (matchingIndex > -1) {
        // Only merge if the incoming item is ALSO a regular item (not a BOM parent)
        const isBomIncoming = TreeType === 'S' || TreeType === 'T';
        if (!isBomIncoming) {
          matchingItem = addedItems[matchingIndex];
        } else {
          // If the incoming item is a BOM parent, force it to be added as a separate line
          matchingIndex = -1;
        }
      }
    }

    if (!matchingItem) {
      const netUnitPrice = isGrossPriceEnabled
        ? round(getTotalPrice(1, Price, 0), TOTAL_AMT_PRECISION)
        : round(getNetUnitPricebyRoundTotalPrice(Price, 0, DEFAULT_TAX_PERCENT), TOTAL_AMT_PRECISION);
      const newItem = {
        ItemCode,
        ItemName,
        Quantity: 1,
        Price,
        VatGroup: DEFAULT_TAX_CODE,
        TaxPercent: DEFAULT_TAX_PERCENT,
        Discount: 0,
        MeasureUnit: InvntryUom,
        FreeText: "",
        ItmsGrpName,
        WhsCode: WhsCode, //storeWHCode,
        BinCode,
        BinAbsEntry,
        NetUnitPrice: netUnitPrice, // Price per Qty after Discount & Tax
        ManBtchNum,
        ManSerNum,
        TreeType,
        isNew: true, // Flag to indicate if this is a new item
        PriceList,
        FCCCItem,
        UomCode: SalesUOM,
        Pcs: 0,
        DiscApplied,
        InvntItem,
        TreeType
      };

      // Calc. the Tax & Total Price based on the Qty
      const totalPrice = round(getTotalPrice(newItem.Quantity, Price, Discount), TOTAL_AMT_PRECISION);
      const priceAfterVat = getTotalPrice(1, Price, Discount);
      const taxAmount = isGrossPriceEnabled ? getTaxAmountbyTotalGrossPrice(totalPrice, newItem.Quantity, DEFAULT_TAX_PERCENT) : round(getTaxAmountbyTotalPrice(totalPrice, DEFAULT_TAX_PERCENT), TOTAL_AMT_PRECISION);

      newItem[taxProp] = taxAmount;
      newItem.TotalPrice = totalPrice;
      newItem.TotalPriceWithTax = isGrossPriceEnabled ? priceAfterVat : totalPrice + taxAmount;
      newItem.PriceWithDisTax = isGrossPriceEnabled ? totalPrice : totalPrice + taxAmount;

      console.log(`[PriceMode][Scan] Item: ${ItemCode} | isGrossPriceEnabled: ${isGrossPriceEnabled} | Price(SAP): ${Price} | NetUnitPrice: ${netUnitPrice} | TotalPriceWithTax: ${newItem.TotalPriceWithTax}`);

      // Add the item to the `context``
      setItem(newItem);

      if (TreeType === 'S') {
        const children = await getBomChildren(ItemCode);
        if (children && children.length > 0) {
          children.forEach(child => {
            const bomChildItem = {
              ItemCode: child.ItemCode,
              ItemName: child.ItemName,
              Quantity: parseFloat(child.BomQuantity || 1) * newItem.Quantity,
              BaseBomQuantity: parseFloat(child.BomQuantity || 1),
              Price: 0,
              PriceBeforDiscount: 0,
              IsGrossLine: "N",
              VatGroup: DEFAULT_TAX_CODE, // Or matching VatGroup
              TaxPercent: 0,
              Discount: 0,
              DiscountAmount: 0,
              MeasureUnit: child.InvntryUom,
              FreeText: "",
              ItmsGrpName: "",
              WhsCode: WhsCode,
              NetUnitPrice: 0,
              ManBtchNum: child.ManBtchNum,
              ManSerNum: child.ManSerNum,
              isNew: true,
              InvntItem: "Y",
              isBomChild: true,           // <--- CRITICAL FLAG
              parentItemCode: ItemCode,   // <--- LINK TO PARENT
              TreeType: 'iIngredient',
              TotalPrice: 0,
              LineTotal: 0,
              TotalPriceWithTax: 0,
            };
            setItem(bomChildItem); // Push to context
          });
        }
      }

    }
    // When an item is scanned more than once, from the 2nd time onwards increment the Qty
    else {
      const updatedItem = { ...matchingItem };
      updatedItem.Quantity = parseFloat(matchingItem.Quantity) + 1;

      // Calc. the Tax & Total Price based on the Qty
      const totalPrice = isGrossPriceEnabled ? getTotalPrice(updatedItem.Quantity, Price, Discount) : round(getTotalPrice(updatedItem.Quantity, Price, Discount), TOTAL_AMT_PRECISION);
      const taxAmount = isGrossPriceEnabled ? getTaxAmountbyTotalGrossPrice(Price, updatedItem.Quantity, DEFAULT_TAX_PERCENT) : round(getTaxAmountbyTotalPrice(totalPrice, DEFAULT_TAX_PERCENT), TOTAL_AMT_PRECISION);
      const priceAfterVat = getTotalPrice(1, Price, Discount);

      updatedItem[taxProp] = taxAmount;
      updatedItem.TotalPrice = totalPrice;
      updatedItem.TotalPriceWithTax = isGrossPriceEnabled ? priceAfterVat : totalPrice + taxAmount;
      updatedItem.isNew = false;

      //Update the item in the `context`
      updateItem(matchingIndex, updatedItem);
    }
  }
}
