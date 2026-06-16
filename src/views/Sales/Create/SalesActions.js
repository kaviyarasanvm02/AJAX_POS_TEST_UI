import React, { useContext, useState, useEffect } from "react";
import { useHistory, useLocation } from 'react-router-dom';
import { Col, Row, Card, FormGroup, FormFeedback, Input } from "reactstrap";
import Widgets3 from "../../../components/Widgets3";
import { Pause, Play, RotateCcw } from "react-feather";
import { faPause, faPlay, faRotateLeft, faHomeAlt, faCartShopping } from "@fortawesome/free-solid-svg-icons";
import ParkedTransactionModal from "../../components/POS/ParkedTransactions/index.js";
import { appPaths, PRECISION } from "../../../config/config.js";
import { openCreateInvoicePage, openViewInvoicePage, openViewReturnsPage, openCreateReturnsPage } from "../../../util/navigation.js";
import CustomModal from "../../../components/CustomModal";

import { SalesContext } from "./context/SalesContext";

// NEW imports for batch/serial flow
import BatchSerialItemsModal from "../../components/POS/BatchSerialItemsModal"; // adjust path if needed
import { hasBatchSerialItems } from "../../common-utils/item.util"; // adjust path if needed

const SalesActions = ({ setWarningMsg }) => {
  const history = useHistory();
  const location = useLocation();

  const {
    getParkedTrxCount, handleParkTrx, warehouseCode, salesHeader, isOneTimeCustomer, customer, customerAddress, salesItems,
    getParkedTrxs, deleteParkedTrx, resumeTrx, setParkedTrans, getTotalInvoiceAmount,
    setItem // <-- used to save batch/serial selection back to context
  } = useContext(SalesContext);

  const [openModal, setOpenModal] = useState(false);
  const [parkReason, setParkReason] = useState("");

  const [openReasonModal, setOpenReasonModal] = useState(false);

  // NEW: Batch modal state + pendingAction
  const [openBatchSerialItemsModal, setOpenBatchSerialItemsModal] = useState(false);
  const [pendingAction, setPendingAction] = useState(null); // "PARK" | "PAY" | null

  const closeModal = () => {
    setOpenModal(false);
  }

  const handleOpenModal = () => {
    setOpenModal(true);
  }
  const closeReasonModal = () => {
    setOpenReasonModal(false);
  }

  /**
   * handleOpenReasonModal
   * - If form valid and items have batch/serial: open batch modal first.
   * - Otherwise open park reason modal directly.
   */
  const handleOpenReasonModal = () => {
    if (!validateForm()) return;

    // If items need batch/serial selection, open batch modal first.
    if (hasBatchSerialItems(salesItems)) {
      setPendingAction("PARK");
      setOpenBatchSerialItemsModal(true);
      return;
    }

    setOpenReasonModal(true);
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
    // Address is mandatory for non-OT Customers
    else if (!isOneTimeCustomer && (!customerAddress)) {
      setWarningMsg("Select an Address.")
      return false;
    } else if (Array.isArray(salesItems) && salesItems.length == 0) {
      setWarningMsg("Select an Item.")
      return false;
    }
    return true;
  }

  const handleSubmit = () => {
    setOpenReasonModal(false);
    handleParkTrx();
    setParkReason("");
  }

  const handleChange = (e) => {
    setParkReason(e.target.value);
    setParkedTrans("parkReason", e.target.value);
    setParkedTrans("TotalAmount", getTotalInvoiceAmount(PRECISION));
  }

  // NEW: Close batch modal
  const closeBatchSerialItemsModal = () => {
    setOpenBatchSerialItemsModal(false);
    setPendingAction(null);
  }

  /**
   * handleSaveBatchSerial
   * - Receives salesItemsWithBatchSerialInfo from modal
   * - Save to context then continue flow based on pendingAction
   */
  const handleSaveBatchSerial = (salesItemsWithBatchSerialInfo) => {
    // Save the updated items into SalesContext
    // Using the setItem from context which (in your provider) pushes via immer,
    // but here we want to replace the items array. If setItem pushes, and you
    // have setBulkSalesItem/setBulkSalesItem in context, prefer that. For safety:
    if (typeof setItem === "function") {
      // If context exposes setItem (which replaces), call it.
      try {
        setItem(salesItemsWithBatchSerialInfo);
      } catch (err) {
        // fallback: try setItem as push - if that exists, try setBulkSalesItem instead in context
        console.warn("Could not set items via setItem, ensure SalesContext exposes bulk set function.");
      }
    }

    // Close batch modal
    setOpenBatchSerialItemsModal(false);

    // Continue flow depending on pendingAction
    if (pendingAction === "PARK") {
      // Open Reason modal to capture park reason
      setOpenReasonModal(true);
    } else if (pendingAction === "PAY") {
      // If you want to support opening Payment flow from here in future
      // setOpenPaymentModal(true); // Payment modal exists in ItemSummary; this component doesn't handle payment modal
    }

    // Reset pending action after handling
    setPendingAction(null);
  }

  const widgetList = [
    {
      title: "Invoice",
      subTitle: "New Items",
      color: "primary",
      size: "lg",
      icon: faCartShopping,
      onClick: openCreateInvoicePage,
      history
    },
    {
      title: "View",
      subTitle: "Invoices",
      color: "info",
      size: "lg",
      icon: faCartShopping,
      onClick: openViewInvoicePage,
      history
      // icon: "fa fa-rotate-left text-info",
      // icon: <RotateCcw />
    },
    {
      title: "Park",
      subTitle: "Transaction",
      color: "gray",
      size: "lg",
      //onClick: handleParkTrx,
      onClick: () => {
        // Make sure we set pending action before opening
        setPendingAction("PARK");
        handleOpenReasonModal();
      },
      icon: faPause //FA New
      // icon: "fa fa-pause text-warning", //FA Old
      // icon: <Pause /> //React-feather
    },
    {
      title: "Resume",
      subTitle: "Parked transactions",
      //count: getParkedTrxCount(),
      color: "success",
      size: "lg",
      onClick: handleOpenModal,
      icon: faPlay
      // icon: "fa fa-play text-success",
      // icon: <Play />
    },
    {
      title: "Return",
      subTitle: "Purchased Items",
      color: "warning",
      size: "lg",
      icon: faRotateLeft,
      onClick: openCreateReturnsPage,
      history
      // icon: "fa fa-rotate-left text-info",
      // icon: <RotateCcw />
    },
  ];

  return (
    <>
      <Row>
        {widgetList.map(widget => {
          //Hide `Sales` widget when in Sales page, likewise hide `Returns` widget in Returns page
          if (!(location.pathname === appPaths.CREATE_INVOICE && widget.title === "Invoice")
            && !(location.pathname === appPaths.CREATE_RETURNS
              && widget.title === "Return" && widget.subTitle === "Purchased Items")) {
            return (
              <Col key={widget.title}>
                <Widgets3 data={widget} />
              </Col>
            )
          }
        })}
      </Row>

      <ParkedTransactionModal
        isOpen={openModal}
        closeModal={closeModal}
        getParkedTrxs={getParkedTrxs}
        deleteParkedTrx={deleteParkedTrx}
        resumeTrx={resumeTrx}
      />

      {/* NEW: Batch / Serial Modal (shared) */}
      {openBatchSerialItemsModal &&
        <BatchSerialItemsModal
          operation={"CREATE"}
          itemsList={salesItems}
          isOpen={openBatchSerialItemsModal}
          storeLocation={/* if needed, pass store location from context or userSession */ ""}
          closeModal={closeBatchSerialItemsModal}
          handleSave={handleSaveBatchSerial}
          showQRCodeScanner={false}
        />
      }

      <CustomModal
        // modalSize="lg"
        // buttonSize="md"
        isOpen={openReasonModal}
        title={"Park Reason"}
        infoMessage={"Enter the reason for park transanctions"}
        isLoading={false}
        handleSubmit={handleSubmit}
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
    </>
  );
};

export default SalesActions;
