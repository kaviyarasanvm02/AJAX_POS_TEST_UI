import React, { useContext, useEffect, useState } from "react";
import {
  Input,
  InputGroup,
  InputGroupAddon,
  InputGroupText,
  Table,
  CustomInput,
} from "reactstrap";
import {
  getTaxAmountbyTotalPrice,
  roundPrice,
} from "../../../common-utils/calculations.util.js";
import {
  systemCurrency,
  currencySymbols,
  TAX_PROPS,
  isGrossPriceEnabled
} from "../../../../config/config.js";
import { ReturnsContext } from "./../context/ReturnsContext";
import ReturnReasonsDropdown from "../../../components/POS/ReturnReasonsDropdown.js";

const ItemsTable = ({ setWarningMsg }) => {
  const {
    returnsItems,
    updateReturnsItem,
    setReturnsItems,
    getTotalQuantity,
    getTotalAmount,
    taxProp,
    setTaxProp,
  } = useContext(ReturnsContext);

  const [currency] = useState(systemCurrency);

  /* ============================================================
     1. ITEM SELECTION LOGIC
  ============================================================ */
  const handleItemSelection = (index, item, event) => {
    setWarningMsg("");
    const { checked } = event.target;
    const updatedItem = { ...item };

    if (checked && (item.U_RemainingOpenQty === null || item.U_RemainingOpenQty > 0)) {
      updatedItem.isSelectedForReturn = true;

      const quantity = item.U_RemainingOpenQty ?? item.Quantity;
      updatedItem.Quantity = quantity;
      updatedItem.InvoiceQuantity = quantity;

      const baseUnitPrice = parseFloat(item.LineTotal) / parseFloat(item.Quantity) || 0;
      // Calculate Unit Price based on config (VIP or VEP)
      // If Gross Price is enabled, we need to add tax to the base unit price (which is usually excl. tax in LineTotal)
      // Assuming LineTotal is Excl. Tax.
      let displayUnitPrice = baseUnitPrice;

      // FIX: Use Gross Price as the base for return calculation
      if (isGrossPriceEnabled) {
        const taxAmtPerUnit = baseUnitPrice * (item.TaxPercent / 100);
        displayUnitPrice = baseUnitPrice + taxAmtPerUnit;
      }
      // Note: Tax is purposely NOT added to displayUnitPrice here because displayUnitPrice IS the Gross Price now
      // and we will set taxProp to 0 below.

      updatedItem.GRNChargingPercent = 0;
      updatedItem.VEPUnitPrice = baseUnitPrice;
      updatedItem.DisplayUnitPrice = displayUnitPrice;
      updatedItem.DiscountAmount = 0; // Reset charging amount
      updatedItem.TotalPrice = displayUnitPrice * quantity; // Total Price is now Gross * Qty
      updatedItem[taxProp] = 0; // Tax set to 0
    } else {
      // FIX 1: Resetting EVERYTHING including tax when unchecked
      updatedItem.isSelectedForReturn = false;
      updatedItem.GRNChargingPercent = 0;
      updatedItem.DisplayUnitPrice = 0;
      updatedItem.DiscountAmount = 0;
      updatedItem.TotalPrice = 0;
      updatedItem[taxProp] = 0; // Tax is now safely reset
    }
    updateReturnsItem(index, updatedItem);
  };

  /* ============================================================
     2. GRN CHARGING LOGIC
  ============================================================ */
  const [globalGRN, setGlobalGRN] = useState("");

  const calculateItemGRN = (item, grnValue) => {
    const grnPercent = parseFloat(grnValue) || 0;
    const quantity = parseFloat(item.Quantity) || 0;

    // Recalculate base unit price from LineTotal (Excl Tax)
    const baseUnitPrice = parseFloat(item.LineTotal) / parseFloat(item.InvoiceQuantity) || 0;

    // Calculate Gross Price first
    let grossUnitPrice = baseUnitPrice;
    if (isGrossPriceEnabled) {
      grossUnitPrice = baseUnitPrice * (1 + item.TaxPercent / 100);
    }

    // Apply GRN on Gross Price
    const grnAmountPerUnit = grossUnitPrice * (grnPercent / 100);

    // New Unit Price (Gross - GRN)
    const newRefundUnitPrice = grossUnitPrice - grnAmountPerUnit;

    let displayUnitPrice = grossUnitPrice; // Keep Original Price for Display

    const totalPrice = newRefundUnitPrice * quantity;
    const taxAmount = 0; // Tax set to 0
    console.log("taxAmount", taxAmount);

    // FIX 2: Store the total GRN charging amount in DiscountAmount variable
    const grnAmountTotal = grnAmountPerUnit * quantity;

    return {
      ...item,
      GRNChargingPercent: grnValue,
      VEPUnitPrice: baseUnitPrice,
      DisplayUnitPrice: displayUnitPrice,
      TotalPrice: totalPrice,
      DiscountAmount: grnAmountTotal,
      [taxProp]: taxAmount,
    };
  };

  const handleGlobalGRNChange = (value) => {
    setGlobalGRN(value);
    const newItems = returnsItems.map(item => {
      if (item.isSelectedForReturn) {
        return calculateItemGRN(item, value);
      }
      return item;
    });
    setReturnsItems(newItems);
  };

  const handleGRNChargingChange = (index, item, grnValue) => {
    const updatedItem = calculateItemGRN(item, grnValue);
    updateReturnsItem(index, updatedItem);
  };

  const handleQuantityChange = (index, item, event) => {
    const value = event.target.value;
    if (value === "") {
      const updatedItem = { ...item, Quantity: "" };
      updateReturnsItem(index, updatedItem);
      return;
    }
    // Force integer
    const quantity = Math.floor(Number(value)) || 0;
    if (quantity > 0 && quantity <= item.InvoiceQuantity) {
      const updatedItem = { ...item, Quantity: quantity };
      handleGRNChargingChange(index, updatedItem, updatedItem.GRNChargingPercent || 0);
    }
  };

  const handleChange = (index, item, event) => {
    const { name, value } = event.target;
    if (value) {
      const updatedItem = { ...item, [name]: value };
      updateReturnsItem(index, updatedItem);
    }
  };

  useEffect(() => {
    if (currency === systemCurrency) setTaxProp(TAX_PROPS.TaxLocal);
    else setTaxProp(TAX_PROPS.TaxForeign);
  }, [currency, setTaxProp]);

  const columns = [
    "", "#", "Item", "Quantity", "Original Disc %",
    "Disc Amount", "Reason", "UNIT PRICE", "TOTAL VIP"
  ];

  return (
    <div className="table-fixed-head">
      <Table size="sm" responsive className="align-items-center table-flush">
        <thead className="thead-light">
          <tr className="border-top-secondary">
            {columns.map((col, idx) => (
              <th key={idx}>{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.isArray(returnsItems) && returnsItems.length > 0 &&
            returnsItems.map((item, key) => (
              <tr key={item.LineNum} className={!item.isSelectedForReturn ? "text-muted" : ""}>
                <td>
                  {/* FIX 3: Restored safety check to show "NA" if no qty remains */}
                  {item.U_RemainingOpenQty === null || item.U_RemainingOpenQty > 0 ? (
                    <CustomInput
                      id={"invoiceItem" + key}
                      type="checkbox"
                      checked={item.isSelectedForReturn || false}
                      onChange={(e) => handleItemSelection(key, item, e)}
                    />
                  ) : "NA"}
                </td>
                <td>{key + 1}</td>
                <td>
                  <h5 className={`mb-0 ${!item.isSelectedForReturn ? "text-muted" : "text-primary"}`}>
                    {item.ItemName}
                  </h5>
                  <small>Code: {item.ItemCode} | WH: {item.WhsCode}</small>
                </td>
                <td>
                  <Input
                    size="sm"
                    type="number"
                    min="1" step="1"
                    pattern="[0-9]*"
                    onKeyPress={(event) => {
                      if (event.key === '.' || event.key === ',' || event.key === '-') {
                        event.preventDefault();
                      }
                    }}
                    value={item.Quantity}
                    onChange={(e) => handleQuantityChange(key, item, e)}
                    disabled={!item.isSelectedForReturn}
                  />
                </td>
                <td>
                  <InputGroup size="sm">
                    <Input value={Number(item.DiscountPercent || 0).toFixed(2)} disabled />
                    <InputGroupAddon addonType="append"><InputGroupText>%</InputGroupText></InputGroupAddon>
                  </InputGroup>
                </td>

                {/* Cleaned up calculation - using stored value now */}
                <td>{currencySymbols[systemCurrency]} {Number(item.DiscountAmount || 0).toFixed(2)}</td>
                <td>
                  <ReturnReasonsDropdown
                    index={key}
                    item={item}
                    name="U_ReturnReason"
                    value={item.U_ReturnReason}
                    handleChange={handleChange}
                    disabled={!item.isSelectedForReturn}
                  />
                </td>
                <td>{currencySymbols[systemCurrency]} {Number(item.VEPUnitPrice || 0).toFixed(2)}</td>
                <td>
                  {currencySymbols[systemCurrency]} {
                    Number(parseFloat(item.TotalPrice || 0) + parseFloat(item[taxProp] || 0)).toFixed(2)
                  }
                </td>
              </tr>
            ))}
        </tbody>
        <tfoot>
          <tr className="font-weight-700">
            <td colSpan={2}></td>
            <td className="text-right">Total Qty</td>
            <td>{Number(getTotalQuantity() || 0).toFixed(2)}</td>
            <td colSpan={4} className="text-right">Total Value</td>
            <td>{currencySymbols[systemCurrency]} {Number(getTotalAmount() || 0).toFixed(2)}</td>
          </tr>
          <tr className="font-weight-700">
            <td colSpan={7} className="text-right align-middle"> GRN Charging %</td>
            <td colSpan={2}>
              <InputGroup size="sm">
                <Input
                  type="number"
                  value={globalGRN}
                  onChange={(e) => handleGlobalGRNChange(e.target.value)}
                  placeholder="0"
                />
                <InputGroupAddon addonType="append"><InputGroupText>%</InputGroupText></InputGroupAddon>
              </InputGroup>
            </td>
          </tr>
          <tr className="font-weight-700 text-primary">
            <td colSpan={8} className="text-right">Rounded Value</td>
            <td>{currencySymbols[systemCurrency]} {roundPrice(getTotalAmount(), 2)}</td>
          </tr>
        </tfoot>
      </Table>
    </div>
  );
};

export default ItemsTable;
