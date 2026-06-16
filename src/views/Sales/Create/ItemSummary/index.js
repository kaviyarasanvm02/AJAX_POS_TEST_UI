import React, { useState, useContext, useEffect } from "react";
import { Row, Col, Button, Card, CardBody, CardHeader, CardFooter, Spinner, FormGroup, Input } from "reactstrap";
import HeaderCard from "../../../../components/Headers/HeaderCardSmall.js";
import ItemsTable from "./ItemsTable.jsx";
import CustomerInfo from "../../../components/POS/CustomerInfo.js";
import OneTimeCustomerInfo from "../../../components/POS/OneTimeCustomerInfo.js";
import DisplayMessage from "../../../../components/DisplayMessage.js";
import PaymentMethodsModal from "./../Payment/";
import BatchSerialItemsModal from "../../../components/POS/BatchSerialItemsModal/index.js";

import PrintCrystalReport from "../../../components/PrintCrystalReport.js";
import InvoiceReceiptModel from "../../../components/POS/InvoiceReceiptModel.js";
import { UserPermissionsContext } from "../../../../contexts/UserPermissionsContext.js";
import { SalesContext } from "./../context/SalesContext.js";

import { formatDate, getValidNumber, formatTime } from "../../../../config/util.js";
import { createInvoice } from "../../../../helper/invoice.js";
import {
  getInvoiceSQRequest, getIncomingPaymentRequest, getSalesBatchSelection
} from "../../../common-utils/prepare-payload.util.js";
import {
  statusColors, customerTypes, portalModules,
  PAYMENT_METHODS, PRECISION, permissions,
  displayModes
} from "../../../../config/config.js";
import { hasBatchSerialItems } from "../../../common-utils/item.util.js";
import { roundPrice } from "../../../common-utils/calculations.util.js";
import { appPaths } from "../../../../config/config.js";
import { useHistory } from 'react-router-dom';
import CustomModal from "../../../../components/CustomModal";
import { getCustomerInfo } from "../../../../helper/customer.js";

const ItemSummary = () => {
  const { userSessionLog, getLocationBasedDefaultCardCode, checkUserPermission } = useContext(UserPermissionsContext);

  const { customer, salesItems, setItem, resetItems,
    salesHeader, resetSalesHeader, clearSalesHeader, setWarehouseCode,
    invoiceResponse, setInvoiceResponse,
    setSalesCustomer,
    isOneTimeCustomer, setIsOneTimeCustomer, isCODCustomer, setIsCODCustomer,
    customerAddress, setCustomerAddress,
    oneTimeCustomerDetails, setOneTimeCustomerDetails,
    getTotalQuantity, getTotalTax, getTaxableAmount, getTotalInvoiceAmount,
    paymentInfo, setPaymentInfo, handleParkTrx, timYardTransaction, setParkedTrans, getPaidAmount,
    transactionId, setTransactionID, getParkedTrxs, cardPaymentInfo, setCardPaymentInfo, isGrossPriceEnabled
  } = useContext(SalesContext);

  const [warningMsg, setWarningMsg] = useState("");
  const [openPaymentModal, setOpenPaymentModal] = useState(false);
  const [openInvoiceReceiptModal, setInvoiceReceiptModal] = useState(false);

  // --- 1. NEW STATE: Controls Batch Modal & Remembers "Park" vs "Payment" intent ---
  const [openBatchSerialItemsModal, setOpenBatchSerialItemsModal] = useState(false);
  const [postBatchAction, setPostBatchAction] = useState(""); // Values: "PARK" or "PAYMENT"

  const [openDuplicateModal, setOpenDuplicateModal] = useState(false);
  const [paymentTypes, setPaymentTypes] = useState("");
  const [surcharge, setSurcharge] = useState("");
  const [change, setChange] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerMobile, setCustomerMobile] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isPaymentAllowed, setIsPaymentAllowed] = useState(false);
  const [openReasonModal, setOpenReasonModal] = useState(false);
  const [parkReason, setParkReason] = useState("");
  const [paidAmount, setPaidAmount] = useState(0);
  const [roundDiff, setRoundDiff] = useState(0);
  const history = useHistory();
  const moduleName = portalModules.PAYMENT;

  useEffect(() => {
    generateNewTransactionID();
  }, []);

  const generateNewTransactionID = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hour = String(now.getHours()).padStart(2, '0');
    const minute = String(now.getMinutes()).padStart(2, '0');
    const second = String(now.getSeconds()).padStart(2, '0');
    const newID = `POS_${year}${month}${day}${hour}${minute}${second}`;
    setTransactionID(newID);
  };

  const closeBatchSerialItemsModal = () => {
    setOpenBatchSerialItemsModal(false);
  }

  // --- 2. LOGIC: After Batch is Selected, decide where to go ---
  const handleSaveBatchSerial = (salesItemsWithBatchSerialInfo) => {
    console.log("Batch Selection Done. Next Action:", postBatchAction);

    // Save the selected batch data to context
    setItem(salesItemsWithBatchSerialInfo);
    closeBatchSerialItemsModal();

    // Routing Logic
    if (postBatchAction === "PARK") {
      // If user clicked PARK, now open the Park Reason window
      setOpenReasonModal(true);
    } else {
      // If user clicked PAYMENT (or default), go to Payment
      handleOpenPaymentModal();
    }

    // Reset the intent
    setPostBatchAction("");
  }

  const closePaymentModal = async (isSuccess = false) => {
    // If modal is closed without confirmed success (e.g. Cancel or X), wipe draft payment states
    if (isSuccess !== true) {
      if (setCardPaymentInfo) setCardPaymentInfo([]);
      setPaidAmount(0);
      setPaymentInfo({});
    }
    setOpenPaymentModal(false);
  }

  const handleOpenPaymentModal = () => {
    setOpenPaymentModal(true);
    setIsPaymentAllowed(checkUserPermission(moduleName, permissions.CREATE));
  }

  const toggleInvoiceReceiptModal = () => {
    setInvoiceReceiptModal(!openInvoiceReceiptModal);
  }

  const closeInvoiceReceiptModal = () => {
    setInvoiceReceiptModal(false);
    resetInvoiceData();
  }

  const closeDuplicateModal = () => {
    setOpenDuplicateModal(false);
  }

  const loadDefaultCustomer = () => {
    const getCustomer = async (cardCode) => {
      try {
        const customerInfo = await getCustomerInfo(cardCode);
        if (customerInfo) {
          const { CardName, CreditLimit, AvailableBalance, LicTradNum, Cellular } = customerInfo[0];
          setOneTimeCustomerDetails({
            ...oneTimeCustomerDetails, CardName, CreditLimit, AvailableBalance, LicTradNum, Cellular
          });
        }
      }
      catch (err) {
        setWarningMsg(err);
      }
    }

    if (isOneTimeCustomer) {
      const cardCode = getLocationBasedDefaultCardCode(isCODCustomer);
      if (cardCode) {
        getCustomer(cardCode);
      }
    }
  };

  const resetInvoiceData = () => {
    generateNewTransactionID();
    setIsOneTimeCustomer(false); // Force reset to false
    setOneTimeCustomerDetails("");
    setIsCODCustomer(false);

    // Toggle back to true after a short delay to trigger useEffect hooks
    // for reloading default customer and opening the OTC popup
    setTimeout(() => {
      setIsOneTimeCustomer(true);
    }, 50);

    setSalesCustomer({});
    setCustomerAddress("");
    resetSalesHeader();
    resetItems();
    setPaymentInfo({});
    if (setCardPaymentInfo) setCardPaymentInfo([]);
    setPaidAmount(0);
    setInvoiceResponse("");
    setWarningMsg("");
    clearSalesHeader();
    setWarehouseCode("");
    history.push(`${appPaths.CREATE_INVOICE}`);
  }

  const closeReasonModal = () => {
    setOpenReasonModal(false);
  }

  // Helper to check for batch items manually (Safety check for SAP property names)
  const checkItemsForBatch = (items) => {
    if (!items || !Array.isArray(items) || items.length === 0) return false;
    return items.some(item =>
      item.ManBtchNum === 'Y' ||
      item.ManSerNum === 'Y' ||
      item.ManageBatchNumbers === 'Y' ||
      item.ManageSerialNumbers === 'Y' ||
      item.isBatch === true ||
      item.isSerial === true
    );
  }

  // --- 3. PARK BUTTON LOGIC ---
  const handleOpenReasonModal = () => {
    if (validateForm()) {
      // Check if we need to select batches FIRST
      let needsBatch = hasBatchSerialItems(salesItems);
      if (!needsBatch) { needsBatch = checkItemsForBatch(salesItems); }

      if (needsBatch) {
        // Set Intent to PARK
        setPostBatchAction("PARK");
        setOpenBatchSerialItemsModal(true);
      } else {
        // No batches needed, go straight to reason
        setOpenReasonModal(true);
      }
    }
  }

  // --- FIXED: Park Submit Logic to Refresh List ---
  const handleParkSubmit = async () => {
    setOpenReasonModal(false); // Close Modal
    await handleParkTrx(); // Wait for Save
    setParkReason(""); // Clear Reason

    // REFRESH THE LIST
    if (getParkedTrxs) {
      getParkedTrxs();
    }
  }

  const handleChange = (e) => {
    setParkReason(e.target.value);
    setParkedTrans("parkReason", e.target.value);
    setParkedTrans("TotalAmount", getTotalInvoiceAmount(PRECISION));
  }

  // --- 4. PAYMENT BUTTON LOGIC ---
  const handleOpenPayment = async () => {
    if (validateForm()) {
      setWarningMsg("");
      let needsBatch = hasBatchSerialItems(salesItems);
      if (!needsBatch) { needsBatch = checkItemsForBatch(salesItems); }

      if (needsBatch) {
        // Set Intent to PAYMENT
        setPostBatchAction("PAYMENT");
        setOpenBatchSerialItemsModal(true);
      }
      else {
        handleOpenPaymentModal();
      }
    }
  }

  const validateForm = () => {
    if (!isOneTimeCustomer && (!customer || !customer.CardName || !customer.CardCode)) {
      setWarningMsg("Select a Customer to proceed!");
      return false;
    }
    else if (!salesHeader?.SalesPersonCode || salesHeader.SalesPersonCode == -1) {
      setWarningMsg("Select a Sales Employee.");
      return false;
    }
    else if (!salesHeader?.NumAtCard || salesHeader.NumAtCard === -1) {
      setWarningMsg("Enter a Reference#.");
      return false;
    }
    else if (!isOneTimeCustomer && (!customerAddress)) {
      setWarningMsg("Select an Address.")
      return false;
    }
    return true;
  }

  const handleSubmit = async () => {
    setIsLoading(true);
    const cardCode = !isOneTimeCustomer ? customer.CardCode
      : getLocationBasedDefaultCardCode(isCODCustomer);

    const invoiceAmount = roundPrice(getTotalInvoiceAmount(PRECISION));
    const diffInvoiceAmount = parseFloat(invoiceAmount - getTotalInvoiceAmount(PRECISION)).toFixed(2);

    const request = getInvoiceSQRequest(cardCode, invoiceAmount, salesHeader, salesItems, customerAddress,
      isCODCustomer, oneTimeCustomerDetails, userSessionLog.storeLocation, userSessionLog?.locationDefaults?.Branch, userSessionLog.counterName, userSessionLog.userName, isGrossPriceEnabled);

    if (timYardTransaction && Object.keys(timYardTransaction).length > 0) {
      const requestSalesBatch = getSalesBatchSelection(salesItems, timYardTransaction)
      request.salesBatchSelection = requestSalesBatch;
    } else {
      request.salesBatchSelection = [];
    }
    if (parseFloat(diffInvoiceAmount) !== 0) {
      setRoundDiff(diffInvoiceAmount);
      request.invoice.Rounding = "tYES";
      request.invoice.RoundingDiffAmount = parseFloat(diffInvoiceAmount);
    }

    request.invoice.U_POS_TransactionID = transactionId;

    setCustomerName(isOneTimeCustomer ? oneTimeCustomerDetails.U_CODCntName ? oneTimeCustomerDetails.U_CODCntName : oneTimeCustomerDetails.CardName : customer.CardName)
    setCustomerMobile(isOneTimeCustomer ? oneTimeCustomerDetails.U_CODTlePhone ? oneTimeCustomerDetails.U_CODTlePhone : oneTimeCustomerDetails.Cellular : customer.Cellular)

    request.invoice.CompanyCode = process.env.REACT_APP_COMPANY_NAME;
    if (customerAddress.Address2) {
      request.invoice.Address2 = customerAddress.Address2;
    }

    const creditPayment = getValidNumber(paymentInfo?.[PAYMENT_METHODS.Credit]?.amount);

    let finalPaidAmount = 0;

    if (creditPayment > 0) {
      finalPaidAmount = creditPayment;
      request.invoice.U_PaymentType = PAYMENT_METHODS.Credit;
      setPaymentTypes(PAYMENT_METHODS.Credit);
    }
    else {
      const paymentAmount = await getPaidAmount();
      finalPaidAmount = paymentAmount;
      const changeAmount = roundPrice(paymentAmount - invoiceAmount, 2);
      const { ipRequest, paymentTypes } = getIncomingPaymentRequest(cardCode,
        invoiceAmount, paymentAmount, paymentInfo, userSessionLog.storeLocation, userSessionLog.counterName, userSessionLog.userName, userSessionLog?.locationDefaults?.Branch, changeAmount, cardPaymentInfo);

      const filteredPaymentTypes = paymentTypes.filter(p => p.amount > 0);
      request.invoice.U_PaymentType = filteredPaymentTypes.map(p => p.type).join(" + ");
      request.incomingPayment = ipRequest;
      const formatted = filteredPaymentTypes
        .filter(p => p.amount > 0)
        .map(p => `${p.type}: ${roundPrice(p.amount).toFixed(2)}`)
        .join(" + ");
      setPaymentTypes(formatted);
      let surchargeAmt = getValidNumber(paymentInfo?.[PAYMENT_METHODS.Card]?.surchargeAmount);
      setSurcharge(surchargeAmt ? surchargeAmt : "");
      request.incomingPayment.U_Change = roundPrice(getPaidAmount() - getTotalInvoiceAmount(), 2)
      setChange(request.incomingPayment?.U_Change ? request.incomingPayment.U_Change : "0.00");
    }

    try {
      const response = await createInvoice(request);

      if (response && response.DocNum) {
        setPaidAmount(finalPaidAmount);
        closePaymentModal(true);
        setInvoiceResponse(response);

        if (response.isExist) {
          setWarningMsg(`Duplicate Transaction! Invoice #${response.DocNum} retrieved.`);
          setOpenDuplicateModal(true);
        } else {
          if (customer?.U_CustomerType != customerTypes.B2B) {
            setInvoiceReceiptModal(true);
          }
        }
      }
    }
    catch (err) {
      if (err.response?.data?.message) {
        setWarningMsg(err.response.data.message);
      }
      else {
        setWarningMsg(err);
      }
    }
    finally {
      setIsLoading(false);
    }
  }

  return (
    <>
      <Card className="shadow">
        <HeaderCard title={"Transaction"} className="border-0" rightContent={
          <div style={{ textAlign: "right" }}>
            {/* <div style={{ fontSize: "14px", fontWeight: "bold", color: "#444", marginBottom: "5px" }}>
              Transaction ID: <span style={{ color: "rgb(255, 0, 0)" }}>{transactionId}</span>
            </div> */}

            {invoiceResponse?.DocNum ?
              <DisplayMessage
                type={invoiceResponse.isExist ? statusColors.WARNING : statusColors.SUCCESS}
                iconSize="text-sm"
                message={
                  invoiceResponse.isExist
                    ? `Duplicate! Invoice #${invoiceResponse.DocNum} retrieved.`
                    : `Invoice #${invoiceResponse.DocNum} created successfully!`
                }
              />
              :
              !isOneTimeCustomer
                ? <CustomerInfo
                  customer={customer}
                  customerAddress={customerAddress}
                  setCustomerAddress={setCustomerAddress}
                />
                : <OneTimeCustomerInfo
                  isCODCustomer={isCODCustomer}
                  oneTimeCustomerDetails={oneTimeCustomerDetails}
                />
            }
          </div>
        } />
        <CardBody className="p-0">
          <ItemsTable />
        </CardBody>
        <CardFooter className="border-0">
          {isLoading ?
            <>
              <small className="my-2 text-primary">
                Processing... &emsp;
              </small>
              <Spinner color="primary" className="reload-spinner" />
            </>
            : invoiceResponse?.DocEntry ?
              <Row className="text-right">
                <Col>
                  <Button
                    color="primary"
                    onClick={resetInvoiceData}
                    className="btn-square"
                    size="lg"
                  >
                    Start New
                  </Button>
                </Col>
              </Row>
              : !invoiceResponse?.DocEntry && Array.isArray(salesItems) && salesItems.length > 0 &&
              <Row className="text-center">
                <Col>
                  <Button
                    color="danger"
                    onClick={resetInvoiceData}
                    className="btn-square"
                    size="lg"
                  >
                    Cancel
                  </Button>
                </Col>
                <Col>
                  {warningMsg &&
                    <DisplayMessage type={statusColors.WARNING} iconSize="text-sm" message={warningMsg} />}
                </Col>
                <Col className="mr-2">
                  {checkUserPermission(moduleName, permissions.CREATE) ?
                    <Button
                      color="success"
                      onClick={handleOpenPayment}
                      className="btn-square"
                      size="lg"
                    >
                      Payment
                    </Button> :
                    <>
                      {isCODCustomer || !isOneTimeCustomer ?
                        <>
                          <Button
                            color="success"
                            onClick={handleOpenPayment}
                            className="btn-square"
                            size="lg"
                          >
                            Payment
                          </Button>
                        </>
                        :
                        <>
                          <Button
                            color="success"
                            onClick={handleOpenReasonModal}
                            className="btn-square"
                            size="lg"
                          >
                            Park to Payment
                          </Button>
                        </>
                      }
                    </>
                  }
                </Col>
              </Row>
          }
        </CardFooter>
      </Card>

      {openBatchSerialItemsModal &&
        <BatchSerialItemsModal
          operation={displayModes.CREATE}
          itemsList={salesItems}
          isOpen={openBatchSerialItemsModal}
          storeLocation={userSessionLog.storeLocation}
          closeModal={closeBatchSerialItemsModal}
          handleSave={handleSaveBatchSerial}
          showQRCodeScanner={false}
        />
      }

      <PaymentMethodsModal
        isOpen={openPaymentModal}
        closeModal={closePaymentModal}
        handleSubmit={handleSubmit}
        isLoading={isLoading}
        warningMsg={warningMsg}
        isPaymentAllowed={isPaymentAllowed}
      />

      <CustomModal
        isOpen={openReasonModal}
        title={"Park Reason"}
        infoMessage={"Enter the reason for park transanctions"}
        isLoading={false}
        handleSubmit={handleParkSubmit}
        closeModal={closeReasonModal}
      >
        <Card className="shadow px-3 py-2">
          <Row>
            <Col md="12">
              <small className="text-muted">Park Reason</small>
              <FormGroup className="mt-1">
                <Input
                  bsSize="md"
                  type="textarea"
                  className="form-control display-4 text-gray-dark"
                  name="CardReason"
                  value={parkReason}
                  onChange={handleChange}
                  placeholder="Enter Park Reason"
                />
              </FormGroup>
            </Col>
          </Row>
        </Card>
      </CustomModal>

      <CustomModal
        isOpen={openDuplicateModal}
        title={"Duplicate Invoice Detected"}
        infoMessage={""}
        isLoading={false}
        handleSubmit={closeDuplicateModal}
        closeModal={closeDuplicateModal}
      >
        <Card className="shadow px-3 py-2 border-0">
          <Row>
            <Col md="12" className="text-center">
              <div className="mb-3">
                <i className="fa fa-exclamation-triangle text-warning fa-3x"></i>
              </div>
              <p style={{ fontSize: "16px", fontWeight: "500" }}>
                This invoice was already posted earlier.
              </p>
              <h3 style={{ color: "green", fontWeight: "bold" }}>
                Invoice Number: {invoiceResponse?.DocNum}
              </h3>
              <p className="text-muted mt-2">
                The duplicate request has been blocked to prevent double billing.
              </p>
            </Col>
          </Row>
        </Card>
      </CustomModal>

      {invoiceResponse?.DocEntry ?
        customer?.U_CustomerType === customerTypes.B2B ?
          <PrintCrystalReport
            className="ml-3"
            moduleName={portalModules.INVOICE}
            docEntry={invoiceResponse.DocEntry}
            customerType={customerTypes.B2B}
            reportName={process.env.REACT_APP_SALES_INVOICE_CRT}
          />
          :
          <InvoiceReceiptModel
            invoiceNo={invoiceResponse.DocNum}
            qrCode={invoiceResponse.qrCode ? invoiceResponse.qrCode : ""}
            companyName={userSessionLog.locationDefaults.U_LocName}
            companyAddress={userSessionLog.locationDefaults.U_LocAddress}
            companyStore={userSessionLog.locationDefaults.U_Store}
            companyPhone={userSessionLog.locationDefaults.U_Phone}
            companyWebsite={userSessionLog.locationDefaults.U_Website}
            companyEmail={userSessionLog.locationDefaults.U_Email}
            userName={localStorage.getItem("UserName")}
            invoiceCounter={invoiceResponse.InvCount ? invoiceResponse.InvCount : ""}
            sdcInvoiceNo={invoiceResponse.SDCInvNum ? invoiceResponse.SDCInvNum : ""}
            sdcTime={invoiceResponse.SDCTime ? invoiceResponse.SDCTime : ""}
            vehicleNo={invoiceResponse.VehicleNo ? invoiceResponse.VehicleNo : ""}
            isOpen={openInvoiceReceiptModal}
            closeModal={closeInvoiceReceiptModal}
            toggleModal={toggleInvoiceReceiptModal}
            invoiceType="============== FISCAL INVOICE =============="
            salesType="--------------- NORMAL SALES ----------------"
            endOfInvoice="======= END OF FISCAL INVOICE ========"
            callFrom="Invoice"
            posNo={userSessionLog.storeLocation}
            firstDate={formatDate(new Date(), "YYYY-MM-DD hh:mm:ss A")}
            invoiceDate={invoiceResponse?.CreateDate || invoiceResponse?.DocDate ? `${formatDate(invoiceResponse.CreateDate || invoiceResponse.DocDate, "YYYY-MM-DD")} ${formatTime((invoiceResponse.CreateTS || invoiceResponse.DocTime)?.toString()?.padStart(6, '0'), "HH:mm:ss")}` : ""}
            secondDate={formatDate(new Date(), "dddd DD/MM/YY hh:mm:ss")}
            user={userSessionLog.userName}
            cashierTIN={userSessionLog.userTIN}
            customerTIN={invoiceResponse.TradeNum ? invoiceResponse.TradeNum : ""}
            customerName={customerName}
            customerMobile={customerMobile}
            referenceNo=""
            terminal={userSessionLog.counterName}
            comments={salesHeader.Comments}
            documentLines={salesItems}
            totalQty={getTotalQuantity()}
            subTotal={getTaxableAmount()}
            tax={getTotalTax()}
            totalAmount={roundPrice(getTotalInvoiceAmount())}
            roundOff={roundDiff}
            paidAmount={paidAmount}
            cashAmount={getValidNumber(paymentInfo?.[PAYMENT_METHODS.Cash]?.amount)}
            paymentType={paymentTypes}
            surcharge={surcharge}
            change={change}
            resetInvoiceData={resetInvoiceData}
            closeWithEsc={true}
          />
        : ""
      }
    </>
  );
};

export default ItemSummary;